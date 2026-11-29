import React, { useState, useRef, useEffect, useCallback } from 'react';
import { View, Text, TextInput, TouchableOpacity, ScrollView, Image, ActivityIndicator, StyleSheet, Modal, KeyboardAvoidingView, Platform, StatusBar } from 'react-native';
import { WebView } from 'react-native-webview';
import { SafeAreaView } from 'react-native-safe-area-context';
import { launchImageLibrary } from 'react-native-image-picker';
import { MapPin, Check, Map, Crosshair, X, Camera, Briefcase, ShoppingBag, Package, ArrowRight, ArrowLeft, Clock, Info, Send, AlertTriangle } from 'lucide-react-native';
import Animated, { FadeInDown, FadeInRight, FadeOutLeft } from 'react-native-reanimated';

import { useQueryClient } from '@tanstack/react-query';
import api from '../services/api';
import { invalidatePosts } from '../hooks/usePosts';
import { normalizePriceInput } from '../utils/postInteractions';
import { useLocation } from '../context/LocationContext';
import { useTheme } from '../context/ThemeContext';
import { formatErrorMessage } from '../utils/errorMessage';
import {
    ALLOWED_IMAGE_TYPES,
    DESCRIPTION_MAX_LENGTH,
    getLocationPayload,
    getLocationSource,
    LocationSource,
    MAX_IMAGE_BYTES,
    MAX_POST_IMAGES,
    sectionForField,
    switchLocationMethod,
    TITLE_MAX_LENGTH,
    validatePostDraft,
    ValidationError,
} from '../utils/postValidation';
import ThemedAlert from '../components/ui/ThemedAlert';
import Stepper from '../components/ui/Stepper';
import { DARK_TILE_URL, LABELS_TILE_URL, MAP_MAX_NATIVE_ZOOM } from '../constants/mapTiles';
import { ACCESSIBILITY_HIT_SLOP } from '../utils/accessibility';

const CreatePostScreen = ({ navigation }: any) => {
    const queryClient = useQueryClient();
    const { colors, isDark } = useTheme();
    const { requestLocation } = useLocation();
    const webviewRef = useRef<any>(null);
    const locationRequestRef = useRef(0);

    // Wizard State
    const [step, setStep] = useState(1);
    const steps = ['Category', 'Details', 'Location', 'Exchange', 'Review'];

    // Form Data
    const [title, setTitle] = useState('');
    const [description, setDescription] = useState('');
    const [type, setType] = useState('job');
    const [subType, setSubType] = useState('');
    const [location, setLocation] = useState('');
    const [coordinates, setCoordinates] = useState<{ lat: number, lng: number } | null>(null);
    const [price, setPrice] = useState('');
    const [availability, setAvailability] = useState('');
    const [acceptsBarter, setAcceptsBarter] = useState(false);
    const [duration, setDuration] = useState(40320); // 28 days
    const [isUrgent, setIsUrgent] = useState(false);
    const [exchangePreference, setExchangePreference] = useState<'money' | 'barter' | 'flexible'>('money');
    const [locationMethod, setLocationMethod] = useState<'detect' | 'pin'>('detect');
    const [locationSource, setLocationSource] = useState<LocationSource | null>(null);
    const [images, setImages] = useState<any[]>([]);

    // UI State
    const [loading, setLoading] = useState(false);
    const [locationLoading, setLocationLoading] = useState(false);
    const [showMapModal, setShowMapModal] = useState(false);
    const [alertConfig, setAlertConfig] = useState<any>({
        visible: false,
        title: '',
        message: '',
        confirmText: 'Confirm',
        onConfirm: () => { },
        onCancel: () => { },
        isDestructive: false,
    });
    const isSubmittingRef = useRef(false);
    const [formError, setFormError] = useState<ValidationError | null>(null);

    const validationDraft = useCallback(() => ({
        type,
        subType,
        title,
        description,
        location,
        latitude: coordinates?.lat,
        longitude: coordinates?.lng,
        locationSource,
        price,
        duration,
        exchangePreference,
    }), [type, subType, title, description, location, coordinates, locationSource, price, duration, exchangePreference]);

    const hasUnsavedChanges = Boolean(
        title.trim() ||
        description.trim() ||
        subType ||
        location ||
        price ||
        images.length > 0 ||
        step > 1
    );

    const resetForm = useCallback(() => {
        setStep(1);
        setTitle('');
        setDescription('');
        setType('job');
        setSubType('');
        setLocation('');
        setCoordinates(null);
        setPrice('');
        setAvailability('');
        setAcceptsBarter(false);
        setDuration(40320);
        setIsUrgent(false);
        setExchangePreference('money');
        setLocationMethod('detect');
        setLocationSource(null);
        setImages([]);
        setFormError(null);
    }, []);

    const promptDiscardConfirmation = useCallback((onConfirmDiscard: () => void) => {
        setAlertConfig({
            visible: true,
            title: 'Discard Post?',
            message: 'You have unsaved changes. Are you sure you want to discard this post?',
            confirmText: 'Discard',
            isDestructive: true,
            onConfirm: () => {
                resetForm();
                setAlertConfig((p: any) => ({ ...p, visible: false }));
                onConfirmDiscard();
            },
            onCancel: () => {
                setAlertConfig((p: any) => ({ ...p, visible: false }));
            }
        });
    }, [resetForm]);

    useEffect(() => {
        const unsubscribe = navigation.addListener('beforeRemove', (e: any) => {
            if (!hasUnsavedChanges || isSubmittingRef.current) {
                return;
            }
            e.preventDefault();
            promptDiscardConfirmation(() => {
                navigation.dispatch(e.data.action);
            });
        });

        return unsubscribe;
    }, [navigation, hasUnsavedChanges, promptDiscardConfirmation]);

    useEffect(() => {
        setFormError(null);
    }, [title, description, type, subType, location, coordinates, locationSource, price, duration, exchangePreference, images]);

    const categories = [
        { id: 'job', label: 'Job Post', sub: 'Hire help for tasks', icon: Briefcase },
        { id: 'service', label: 'Offering Services', sub: 'Share your skills', icon: Package },
        { id: 'sell', label: 'Sell or Rent', sub: 'List items, homes, etc.', icon: ShoppingBag },
    ];

    const durations = [
        { label: '15 Mins', value: 15 },
        { label: '3 Hours', value: 180 },
        { label: '7 Days', value: 10080 },
        { label: '28 Days', value: 40320 },
    ];

    const pickImage = async () => {
        const remaining = MAX_POST_IMAGES - images.length;
        if (remaining <= 0) {
            showAlert('Photos', `You can add up to ${MAX_POST_IMAGES} photos.`);
            return;
        }

        const result = await launchImageLibrary({
            mediaType: 'photo',
            quality: 0.8,
            selectionLimit: remaining,
        });

        if (result.didCancel || !result.assets?.length) return;

        const validAssets = result.assets.filter(asset => {
            const type = asset.type || 'image/jpeg';
            return ALLOWED_IMAGE_TYPES.includes(type) && (!asset.fileSize || asset.fileSize <= MAX_IMAGE_BYTES);
        });

        if (validAssets.length !== result.assets.length) {
            showAlert('Unsupported Photo', `Use JPEG, PNG or WebP images under 5 MB. ${validAssets.length} photo(s) were added.`);
        }

        const newImages = validAssets.slice(0, remaining).map(asset => ({
            uri: asset.uri,
            name: asset.fileName || `image_${Date.now()}.jpg`,
            type: asset.type || 'image/jpeg',
        }));

        if (newImages.length) setImages([...images, ...newImages]);
    };

    const removeImage = (index: number) => {
        setImages(images.filter((_, i) => i !== index));
    };

    const changeLocationMethod = (nextMethod: 'detect' | 'pin') => {
        if (nextMethod === locationMethod) return;

        const cleared = switchLocationMethod({
            method: locationMethod,
            location,
            latitude: coordinates?.lat,
            longitude: coordinates?.lng,
        }, nextMethod);

        locationRequestRef.current += 1;
        setLocationMethod(nextMethod);
        setLocation(cleared.location);
        setCoordinates(null);
        setLocationSource(null);
        setLocationLoading(false);
        setShowMapModal(false);
        setFormError(null);
    };

    const reverseGeocode = async (lat: number, lon: number) => {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 8000);

        try {
            const response = await fetch(
                `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lon}&addressdetails=1`,
                { headers: { 'User-Agent': 'MyCircleApp/1.0' }, signal: controller.signal },
            );
            if (!response.ok) throw new Error(`Geocode failed: ${response.status}`);
            const data = await response.json();
            if (data.display_name) {
                const parts = data.display_name.split(', ');
                if (parts.length > 2) return `${parts[0]}, ${parts[1]}`;
                return data.display_name;
            }
        } catch (e) { console.error(e); }
        finally { clearTimeout(timeoutId); }

        return `Pinned Location (${lat.toFixed(2)}, ${lon.toFixed(2)})`;
    };

    const handleCreate = async () => {
        if (isSubmittingRef.current) return;

        const invalid = validatePostDraft('all', validationDraft());
        if (invalid) {
            setFormError(invalid);
            setStep(sectionForField(invalid.field) === 'category' ? 1
                : sectionForField(invalid.field) === 'details' ? 2
                : sectionForField(invalid.field) === 'location' ? 3 : 4);
            return;
        }

        const locationFields = getLocationPayload({
            method: locationMethod,
            location,
            latitude: coordinates?.lat,
            longitude: coordinates?.lng,
        });

        if (!locationFields) {
            setFormError({ field: 'location', message: 'Confirm a location using one option before publishing.', section: 'location' });
            setStep(3);
            return;
        }

        isSubmittingRef.current = true;
        setLoading(true);
        try {
            const formData = new FormData();
            formData.append('title', title);
            formData.append('description', description);
            formData.append('type', type);
            if (subType) formData.append('subType', subType);
            formData.append('location', locationFields.location);
            formData.append('latitude', locationFields.latitude.toString());
            formData.append('longitude', locationFields.longitude.toString());
            formData.append('locationSource', locationFields.locationSource);
            const normalizedPrice = normalizePriceInput(price);
            if (normalizedPrice !== undefined) formData.append('price', normalizedPrice);
            if (availability.trim()) formData.append('availability', availability.trim());
            formData.append('duration', duration.toString());
            formData.append('isUrgent', isUrgent.toString());
            formData.append('exchangePreference', exchangePreference);
            formData.append('acceptsBarter', acceptsBarter.toString());

            images.forEach((image) => {
                formData.append('images', image as any);
            });

            await api.post('/posts', formData, { headers: { 'Content-Type': 'multipart/form-data' } });
            await invalidatePosts(queryClient);

            showAlert('Success', 'Post created successfully!', () => {
                resetForm();
                isSubmittingRef.current = false;
                navigation.navigate('Feed');
            });
        } catch (error: any) {
            console.error(error);
            isSubmittingRef.current = false;
            showAlert('Error', formatErrorMessage(error, 'Failed to create post. Please try again.'));
        } finally {
            setLoading(false);
        }
    };

    const showAlert = (title: string, message: any, onConfirm?: () => void) => {
        setAlertConfig({
            visible: true,
            title,
            message: formatErrorMessage(message, typeof message === 'string' ? message : 'An error occurred'),
            confirmText: 'OK',
            onConfirm: onConfirm || (() => setAlertConfig((p: any) => ({ ...p, visible: false }))),
            isDestructive: false,
        });
    };

    const getSubTypes = () => {
        switch (type) {
            case 'job': return [{ id: 'hiring', label: 'Hiring' }, { id: 'seeking', label: 'Seeking' }];
            case 'service': return [{ id: 'offering', label: 'Offering' }, { id: 'requesting', label: 'Requesting' }];
            case 'sell': return [{ id: 'sell', label: 'Selling' }, { id: 'rent', label: 'Renting' }];
            default: return [];
        }
    };

    const renderStep1 = () => (
        <Animated.View entering={FadeInRight} exiting={FadeOutLeft} style={styles.stepContainer}>
            <Text style={styles.stepTitle}>Select Category</Text>
            <View style={styles.grid}>
                {categories.map((cat) => (
                    <TouchableOpacity key={cat.id} onPress={() => { setType(cat.id); setSubType(''); }} style={styles.cardWrapper}>
                        <View style={[styles.categoryCard, type === cat.id && styles.activeCard]}>
                            <View style={[styles.iconCircle, { backgroundColor: type === cat.id ? '#af25f4' : 'rgba(255,255,255,0.05)' }]}>
                                <cat.icon size={24} color={type === cat.id ? '#ffffff' : '#94a3b8'} />
                            </View>
                            <Text style={[styles.cardTitle, type === cat.id && styles.activeCardText]}>{cat.label}</Text>
                            <Text style={styles.cardSub}>{cat.sub}</Text>
                        </View>
                    </TouchableOpacity>
                ))}
            </View>

            <Text style={[styles.stepTitle, { marginTop: 32, fontSize: 18 }]}>Type</Text>
            <View style={styles.subTypeGrid}>
                {getSubTypes().map((st) => (
                    <TouchableOpacity key={st.id} onPress={() => setSubType(st.id)} style={[styles.subTypePill, subType === st.id && styles.activePill]}>
                        <Text style={[styles.pillText, subType === st.id && styles.activePillText]}>{st.label}</Text>
                    </TouchableOpacity>
                ))}
            </View>
        </Animated.View>
    );

    const renderStep2 = () => (
        <Animated.View entering={FadeInRight} exiting={FadeOutLeft} style={styles.stepContainer}>
            <Text style={styles.stepTitle}>Post Details</Text>
            <View style={styles.inputCard}>
                <View style={styles.inputGroup}>
                    <Text style={styles.label}>Title</Text>
                    <TextInput
                        style={styles.glassInput}
                        placeholder="What are you offering?"
                        placeholderTextColor="#64748b"
                        value={title}
                        maxLength={TITLE_MAX_LENGTH}
                        onChangeText={setTitle}
                    />
                </View>
                <View style={[styles.inputGroup, { marginBottom: 0 }]}>
                    <Text style={styles.label}>Description</Text>
                    <TextInput
                        style={[styles.glassInput, styles.textArea]}
                        placeholder="Describe your post..."
                        placeholderTextColor="#64748b"
                        value={description}
                        multiline
                        maxLength={DESCRIPTION_MAX_LENGTH}
                        onChangeText={setDescription}
                    />
                </View>
                <View style={[styles.inputGroup, { marginBottom: 0 }]}>
                    <Text style={styles.label}>Availability</Text>
                    <TextInput
                        style={[styles.glassInput, styles.textAreaSmall]}
                        placeholder="Weekday evenings, weekends, 2 hours/day..."
                        placeholderTextColor="#64748b"
                        value={availability}
                        multiline
                        onChangeText={setAvailability}
                    />
                </View>
            </View>

            <View style={styles.imageSection}>
                <Text style={styles.stepTitleSmall}>Photos</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.photoScrollContent}>
                    <TouchableOpacity onPress={pickImage} style={styles.addPhotoButtonGlass}>
                        <Camera size={24} color="#af25f4" />
                        <Text style={styles.addPhotoText}>Add Photo</Text>
                    </TouchableOpacity>
                    {images.map((img, idx) => (
                        <View key={idx} style={styles.imageWrapper}>
                            <Image source={{ uri: img.uri }} style={styles.imagePreview} />
                            <TouchableOpacity onPress={() => removeImage(idx)} style={styles.removeImageButton}>
                                <X size={14} color="white" />
                            </TouchableOpacity>
                        </View>
                    ))}
                </ScrollView>
            </View>
        </Animated.View>
    );

    const renderStep3 = () => (
        <Animated.View entering={FadeInRight} style={styles.stepContainer}>
            <Text style={styles.stepTitle}>Post Location</Text>
            <View style={styles.methodTabs}>
                {['detect', 'pin'].map((m) => (
                    <TouchableOpacity key={m} onPress={() => changeLocationMethod(m as 'detect' | 'pin')} style={[styles.methodTab, locationMethod === m && styles.activeMethodTab]}>
                        <Text style={[styles.methodTabText, locationMethod === m && styles.activeMethodTabText]}>{m === 'detect' ? 'DETECT GPS' : m.toUpperCase()}</Text>
                    </TouchableOpacity>
                ))}
            </View>

            <View style={styles.inputCard}>
                {locationMethod === 'detect' && (
                    <TouchableOpacity onPress={async () => {
                        const requestId = ++locationRequestRef.current;
                        setLocationLoading(true);
                        try {
                            const coords = await requestLocation();
                            if (requestId !== locationRequestRef.current) return;

                            if (coords) {
                                const addr = await reverseGeocode(coords.lat, coords.lng);
                                if (requestId !== locationRequestRef.current) return;
                                setCoordinates({ lat: coords.lat, lng: coords.lng });
                                setLocation(addr);
                                setLocationSource(getLocationSource('detect'));
                            } else {
                                showAlert('Location Access', 'Please ensure location permissions and GPS are enabled to detect your location.');
                            }
                        } catch {
                            if (requestId === locationRequestRef.current) {
                                showAlert('Location Error', 'Unable to retrieve your current location. Please try pinning on the map.');
                            }
                        } finally {
                            if (requestId === locationRequestRef.current) setLocationLoading(false);
                        }
                    }} style={styles.detectBtn}>
                        {locationLoading ? <ActivityIndicator color="#af25f4" /> : <><Crosshair size={20} color="#af25f4" /><Text style={styles.detectBtnText}>Detect My Location</Text></>}
                    </TouchableOpacity>
                )}
                {locationMethod === 'pin' && (
                    <TouchableOpacity onPress={() => setShowMapModal(true)} style={styles.detectBtn}>
                        <Map size={20} color="#af25f4" />
                        <Text style={styles.detectBtnText}>{coordinates ? 'Change Pin' : 'Pin on Map'}</Text>
                    </TouchableOpacity>
                )}
                {location ? <Text style={styles.locationConfirmation}><Check size={14} color="#10b981" /> {location}</Text> : null}
            </View>
        </Animated.View>
    );

    const renderStep4 = () => (
        <Animated.View entering={FadeInRight} style={styles.stepContainer}>
            <Text style={styles.stepTitle}>Exchange</Text>
            <View style={styles.inputCard}>
                <View style={styles.inputGroup}>
                    <Text style={styles.label}>Price / Budget (₹)</Text>
                    <TextInput
                        style={styles.glassInput}
                        keyboardType="decimal-pad"
                        value={price}
                        onChangeText={(text) => {
                            const clean = text.replace(/[^0-9.]/g, '');
                            const parts = clean.split('.');
                            const sanitized = parts.length > 2 ? `${parts[0]}.${parts.slice(1).join('')}` : clean;
                            setPrice(sanitized);
                        }}
                        placeholder="0"
                        placeholderTextColor="#64748b"
                    />
                </View>
                <View style={styles.inputGroup}>
                    <Text style={styles.label}>Expected Duration</Text>
                    <View style={styles.durationGrid}>
                        {durations.map((item) => (
                            <TouchableOpacity
                                key={item.value}
                                onPress={() => setDuration(item.value)}
                                style={[styles.durationPill, duration === item.value && styles.activeDurationPill]}
                            >
                                <Text style={[styles.durationPillText, duration === item.value && styles.activeDurationPillText]}>
                                    {item.label}
                                </Text>
                            </TouchableOpacity>
                        ))}
                    </View>
                </View>
                <TouchableOpacity onPress={() => setIsUrgent(!isUrgent)} style={[styles.checkboxRow, { marginBottom: 20 }]}>
                    <View style={[styles.checkbox, isUrgent && styles.checkboxActive]}>{isUrgent && <Check size={12} color="#ffffff" />}</View>
                    <Text style={styles.checkboxLabel}>Mark as urgent</Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={() => setAcceptsBarter(!acceptsBarter)} style={styles.checkboxRow}>
                    <View style={[styles.checkbox, acceptsBarter && styles.checkboxActive]}>{acceptsBarter && <Check size={12} color="#ffffff" />}</View>
                    <Text style={styles.checkboxLabel}>Open to Barter / Favour</Text>
                </TouchableOpacity>

                <View style={[styles.inputGroup, { marginTop: 20 }]}>
                    <Text style={styles.label}>Exchange Preference</Text>
                    <View style={styles.prefGrid}>
                        {['money', 'barter', 'flexible'].map((p) => (
                            <TouchableOpacity key={p} onPress={() => setExchangePreference(p as any)} style={[styles.prefBtn, exchangePreference === p && styles.activePrefBtn]}>
                                <Text style={[styles.prefBtnText, exchangePreference === p && styles.activePrefBtnText]}>{p.toUpperCase()}</Text>
                            </TouchableOpacity>
                        ))}
                    </View>
                </View>
            </View>
        </Animated.View>
    );

    const renderStep5 = () => (
        <Animated.View entering={FadeInRight} style={styles.stepContainer}>
            <Text style={styles.stepTitle}>Review</Text>
            <View style={styles.previewCard}>
                <View style={styles.previewHeader}>
                    <View style={styles.typeBadge}><Text style={styles.typeBadgeText}>{(subType || type).toUpperCase()}</Text></View>
                    {isUrgent && <View style={styles.urgentBadge}><Text style={styles.urgentBadgeText}>URGENT</Text></View>}
                    <Text style={styles.previewPrice}>₹ {price || '0'}</Text>
                </View>
                <Text style={styles.previewTitle}>{title}</Text>
                <Text style={styles.previewDesc} numberOfLines={4}>{description}</Text>
                {!!availability && (
                    <Text style={styles.previewMeta}>Availability: {availability}</Text>
                )}
                {images.length > 0 && (
                    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.reviewImages}>
                        {images.map((image, index) => (
                            <Image key={index} source={{ uri: image.uri }} style={styles.reviewImage} />
                        ))}
                    </ScrollView>
                )}
                <View style={styles.reviewDetails}>
                    <Text style={styles.previewMeta}>Exchange: {exchangePreference.toUpperCase()}</Text>
                    <Text style={styles.previewMeta}>Barter: {acceptsBarter ? 'Yes' : 'No'}</Text>
                </View>
                <View style={styles.previewFooter}>
                    <View style={styles.footerInfo}><MapPin size={12} color="#94a3b8" /><Text style={styles.footerInfoText}>{location}</Text></View>
                    <View style={styles.footerInfo}><Clock size={12} color="#94a3b8" /><Text style={styles.footerInfoText}>{durations.find(d => d.value === duration)?.label}</Text></View>
                </View>
            </View>
        </Animated.View>
    );

    const goNext = () => {
        const sectionByStep: Record<number, 'category' | 'details' | 'location' | 'exchange'> = {
            1: 'category',
            2: 'details',
            3: 'location',
            4: 'exchange',
        };

        if (step < 5) {
            const invalid = validatePostDraft(sectionByStep[step], validationDraft());
            if (invalid) {
                setFormError(invalid);
                return;
            }
            setStep(step + 1);
            return;
        }

        handleCreate();
    };

    const goBack = () => {
        if (step > 1) {
            setStep(step - 1);
        } else if (hasUnsavedChanges) {
            promptDiscardConfirmation(() => navigation.goBack());
        } else {
            resetForm();
            navigation.goBack();
        }
    };

    return (
        <SafeAreaView style={[styles.mainContainer, { backgroundColor: colors.background }]}>
            <StatusBar barStyle="light-content" />

            {/* Modern Gradient Background */}
            <View pointerEvents="none" style={styles.backgroundGradient}>
                <View style={[styles.gradientLayer, { backgroundColor: colors.gradientStart }]} />
                <View style={[styles.gradientLayer, { backgroundColor: colors.gradientMiddle, opacity: isDark ? 0.8 : 0.45 }]} />
                <View style={[styles.gradientLayer, { backgroundColor: colors.gradientEnd, opacity: isDark ? 0.6 : 0.32 }]} />
            </View>

            {/* Header */}
            <Animated.View entering={FadeInDown.delay(100).duration(600).springify()} style={styles.header}>
                <TouchableOpacity
                    onPress={() => {
                        if (step > 1) {
                            setStep(step - 1);
                        } else if (hasUnsavedChanges) {
                            promptDiscardConfirmation(() => navigation.goBack());
                        } else {
                            resetForm();
                            navigation.goBack();
                        }
                    }}
                    style={[styles.headerBackButton, { backgroundColor: colors.card, borderColor: colors.borderSoft }]}
                >
                    <ArrowLeft size={20} color={colors.text} />
                </TouchableOpacity>
                <Text style={[styles.headerTitleMain, { color: colors.text }]}>New Post</Text>
                <TouchableOpacity
                    onPress={() => navigation.navigate('Support', { type: 'help' })}
                    accessibilityRole="button"
                    accessibilityLabel="Help creating a post"
                    hitSlop={ACCESSIBILITY_HIT_SLOP}
                    style={styles.helpButton}
                >
                    <Info size={20} color={colors.textSecondary} />
                </TouchableOpacity>
            </Animated.View>

            <Stepper currentStep={step} steps={steps} />

            <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }}>
                <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
                    {step === 1 && renderStep1()}
                    {step === 2 && renderStep2()}
                    {step === 3 && renderStep3()}
                    {step === 4 && renderStep4()}
                    {step === 5 && renderStep5()}
                </ScrollView>
            </KeyboardAvoidingView>

            <View style={styles.footerGlass}>
                {formError && (
                    <View style={styles.errorBanner}>
                        <AlertTriangle size={16} color="#fca5a5" />
                        <Text style={styles.errorBannerText}>{formError.message}</Text>
                    </View>
                )}
                <View style={styles.footerContent}>
                    <TouchableOpacity onPress={goBack} style={styles.footerBackButton}>
                        <Text style={styles.footerBackText}>{step === 1 ? 'Cancel' : 'Back'}</Text>
                    </TouchableOpacity>
                    <TouchableOpacity onPress={goNext} style={styles.nextButtonNeon}>
                        <View style={styles.nextButtonInner}>
                            {loading ? <ActivityIndicator color="#fff" /> : <><Text style={styles.nextButtonText}>{step === 5 ? 'Launch' : 'Next'}</Text>{step === 5 ? <Send size={18} color="#fff" style={{ marginLeft: 8 }} /> : <ArrowRight size={18} color="#fff" style={{ marginLeft: 8 }} />}</>}
                        </View>
                    </TouchableOpacity>
                </View>
            </View>

            {/* Modals */}
            <Modal visible={showMapModal} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setShowMapModal(false)}>
                <View style={{ flex: 1, backgroundColor: '#09090b' }}>
                    <View style={styles.modalHeader}>
                        <Text style={styles.modalTitle}>Pin Location</Text>
                        <TouchableOpacity onPress={() => setShowMapModal(false)}>
                            <X size={24} color="#fff" />
                        </TouchableOpacity>
                    </View>
                    <WebView
                        originWhitelist={['*']}
                        source={{
                            html: `
                            <!DOCTYPE html><html><head><meta name="viewport" content="width=device-width, initial-scale=1.0" /><link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" /><script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script><style>
                                body { margin: 0; background: #09090b; } #map { height: 100vh; width: 100vw; } .locate-btn { position: absolute; bottom: 30px; right: 20px; width: 50px; height: 50px; background: #af25f4; border-radius: 25px; z-index: 1000; border: none; color: white; display: flex; justify-content: center; align-items: center; }
                            </style></head><body>
                                <div id="map"></div><button class="locate-btn" onclick="window.ReactNativeWebView.postMessage(JSON.stringify({type:'requestLoc'}))">GPS</button>
                                <script>
                                    var map = L.map('map', { zoomControl: false }).setView([${coordinates?.lat || 28.61}, ${coordinates?.lng || 77.20}], 15);
                                    L.tileLayer('${DARK_TILE_URL}', { maxNativeZoom: ${MAP_MAX_NATIVE_ZOOM}, maxZoom: 19 }).addTo(map);
                                    L.tileLayer('${LABELS_TILE_URL}', { maxNativeZoom: ${MAP_MAX_NATIVE_ZOOM}, maxZoom: 19 }).addTo(map);
                                    var marker; map.on('click', function(e) { if(marker) map.removeLayer(marker); marker = L.marker(e.latlng).addTo(map); window.ReactNativeWebView.postMessage(JSON.stringify({type:'location', lat:e.latlng.lat, lng:e.latlng.lng})); });
                                    window.updateCenter = function(lat, lng) { map.flyTo([lat, lng], 16); if(marker) map.removeLayer(marker); marker = L.marker([lat, lng]).addTo(map); };
                                </script></body></html>
                            `}}
                        ref={webviewRef}
                        onMessage={async (e) => {
                            let data: any;
                            try {
                                data = JSON.parse(e.nativeEvent.data);
                            } catch (error) {
                                console.warn('Ignoring invalid map message', error);
                                return;
                            }
                            if (!data || typeof data !== 'object') return;

                            const requestId = locationRequestRef.current;
                            const hasValidCoordinates = (lat: any, lng: any) =>
                                Number.isFinite(Number(lat)) && Number.isFinite(Number(lng))
                                && Math.abs(Number(lat)) <= 90 && Math.abs(Number(lng)) <= 180;

                            try {
                                if (data.type === 'location') {
                                    if (!hasValidCoordinates(data.lat, data.lng)) return;
                                    const lat = Number(data.lat);
                                    const lng = Number(data.lng);
                                    const addr = await reverseGeocode(lat, lng);
                                    if (requestId !== locationRequestRef.current) return;
                                    setCoordinates({ lat, lng });
                                    setLocation(addr);
                                    setLocationSource(getLocationSource('pin'));
                                } else if (data.type === 'requestLoc') {
                                    const coords = await requestLocation();
                                    if (requestId !== locationRequestRef.current) return;

                                    if (coords) {
                                        if (!hasValidCoordinates(coords.lat, coords.lng)) return;
                                        const lat = Number(coords.lat);
                                        const lng = Number(coords.lng);
                                        const addr = await reverseGeocode(lat, lng);
                                        if (requestId !== locationRequestRef.current) return;
                                        setCoordinates({ lat, lng });
                                        setLocation(addr);
                                        setLocationSource(getLocationSource('pin'));
                                        webviewRef.current?.injectJavaScript(`window.updateCenter(${lat}, ${lng})`);
                                    } else {
                                        showAlert('Location Access', 'Unable to get your current location. Check permission and GPS, then try again.');
                                    }
                                }
                            } catch (error) {
                                console.warn('Map message handling failed', error);
                            }
                        }}
                    />
                    <TouchableOpacity onPress={() => setShowMapModal(false)} style={styles.confirmModalBtn}>
                        <Text style={styles.confirmModalBtnText}>Confirm Pin</Text>
                    </TouchableOpacity>
                </View>
            </Modal>

            <ThemedAlert
                visible={alertConfig.visible}
                title={alertConfig.title}
                message={alertConfig.message}
                confirmText={alertConfig.confirmText}
                isDestructive={alertConfig.isDestructive}
                onCancel={() => {
                    if (alertConfig.onCancel) {
                        alertConfig.onCancel();
                    } else {
                        setAlertConfig((p: any) => ({ ...p, visible: false }));
                    }
                }}
                onConfirm={alertConfig.onConfirm}
            />
        </SafeAreaView>
    );
};

const styles = StyleSheet.create({
    mainContainer: {
        flex: 1,
        backgroundColor: '#0a0a0a'
    },
    backgroundGradient: {
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
    },
    gradientLayer: {
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 24,
        paddingVertical: 16,
    },
    headerBackButton: {
        width: 40,
        height: 40,
        borderRadius: 20,
        backgroundColor: 'rgba(255,255,255,0.1)',
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.2)'
    },
    headerTitleMain: {
        fontSize: 20,
        fontWeight: '800',
        color: '#ffffff'
    },
    helpButton: {
        width: 40,
        height: 40,
        alignItems: 'center',
        justifyContent: 'center'
    },
    scrollContent: {
        paddingHorizontal: 24,
        paddingBottom: 120
    },
    stepContainer: {
        paddingTop: 8
    },
    stepTitle: {
        fontSize: 28,
        fontWeight: '800',
        color: '#ffffff',
        marginBottom: 24
    },
    stepTitleSmall: {
        fontSize: 18,
        fontWeight: '700',
        color: '#ffffff',
        marginBottom: 16
    },
    grid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        justifyContent: 'space-between'
    },
    cardWrapper: {
        width: '48%',
        marginBottom: 16
    },
    categoryCard: {
        padding: 20,
        alignItems: 'center',
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.05)'
    },
    activeCard: {
        borderColor: '#af25f4',
        backgroundColor: 'rgba(175, 37, 244, 0.05)'
    },
    iconCircle: {
        width: 56,
        height: 56,
        borderRadius: 28,
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: 12
    },
    cardTitle: {
        fontSize: 16,
        fontWeight: '700',
        color: '#94a3b8',
        marginBottom: 4
    },
    activeCardText: {
        color: '#ffffff'
    },
    cardSub: {
        fontSize: 12,
        color: '#64748b',
        textAlign: 'center'
    },
    subTypeGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 12
    },
    subTypePill: {
        paddingHorizontal: 24,
        paddingVertical: 12,
        borderRadius: 30,
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.1)',
        backgroundColor: 'rgba(255,255,255,0.02)'
    },
    activePill: {
        borderColor: '#af25f4',
        backgroundColor: '#af25f4'
    },
    pillText: {
        color: '#94a3b8',
        fontWeight: '700'
    },
    activePillText: {
        color: '#ffffff'
    },
    inputCard: {
        padding: 20,
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.05)',
        marginBottom: 24
    },
    inputGroup: {
        marginBottom: 24
    },
    label: {
        fontSize: 14,
        color: '#94a3b8',
        marginBottom: 10,
        fontWeight: '600'
    },
    glassInput: {
        backgroundColor: 'rgba(255,255,255,0.05)',
        borderRadius: 16,
        padding: 16,
        color: '#ffffff',
        fontSize: 16,
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.1)'
    },
    textArea: {
        height: 120,
        textAlignVertical: 'top'
    },
    textAreaSmall: {
        height: 88,
        textAlignVertical: 'top'
    },
    dualInputRow: {
        flexDirection: 'row',
        gap: 12
    },
    dualInput: {
        flex: 1
    },
    imageSection: {
        marginTop: 8
    },
    photoScrollContent: {
        gap: 12
    },
    addPhotoButtonGlass: {
        width: 100,
        height: 100,
        borderRadius: 20,
        borderWidth: 2,
        borderColor: '#af25f4',
        borderStyle: 'dashed',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: 'rgba(175, 37, 244, 0.05)'
    },
    addPhotoText: {
        fontSize: 11,
        color: '#af25f4',
        marginTop: 6,
        fontWeight: '700'
    },
    imageWrapper: {
        width: 100,
        height: 100,
        borderRadius: 20,
        overflow: 'hidden'
    },
    imagePreview: {
        width: '100%',
        height: '100%'
    },
    removeImageButton: {
        position: 'absolute',
        top: 6,
        right: 6,
        backgroundColor: 'rgba(255,0,0,0.8)',
        width: 24,
        height: 24,
        borderRadius: 12,
        alignItems: 'center',
        justifyContent: 'center'
    },
    footerGlass: {
        position: 'absolute',
        bottom: 0,
        left: 0,
        right: 0,
        borderTopWidth: 1,
        borderColor: 'rgba(255,255,255,0.08)'
    },
    footerContent: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 24,
        paddingVertical: 20,
        paddingBottom: Platform.OS === 'ios' ? 40 : 20
    },
    footerBackButton: {
        padding: 12
    },
    footerBackText: {
        color: '#94a3b8',
        fontSize: 16,
        fontWeight: '600'
    },
    nextButtonNeon: {
        minWidth: 160
    },
    nextButtonInner: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        paddingVertical: 14,
        backgroundColor: '#af25f4'
    },
    nextButtonText: {
        color: '#ffffff',
        fontSize: 16,
        fontWeight: '700'
    },
    methodTabs: {
        flexDirection: 'row',
        gap: 10,
        marginBottom: 20
    },
    methodTab: {
        flex: 1,
        paddingVertical: 12,
        alignItems: 'center',
        borderRadius: 12,
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.1)'
    },
    activeMethodTab: {
        borderColor: '#af25f4',
        backgroundColor: 'rgba(175, 37, 244, 0.1)'
    },
    methodTabText: {
        color: '#64748b',
        fontWeight: '700',
        fontSize: 12
    },
    activeMethodTabText: {
        color: '#af25f4'
    },
    suggestionItem: {
        paddingVertical: 12,
        borderBottomWidth: 1,
        borderBottomColor: 'rgba(255,255,255,0.05)'
    },
    suggestionText: {
        color: '#ffffff',
        fontSize: 14
    },
    detectBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        paddingVertical: 16,
        gap: 10,
        backgroundColor: 'rgba(175, 37, 244, 0.05)',
        borderRadius: 16,
        borderWidth: 1,
        borderColor: '#af25f4'
    },
    detectBtnText: {
        color: '#af25f4',
        fontWeight: 'bold'
    },
    locationConfirmation: {
        marginTop: 16,
        color: '#10b981',
        fontWeight: '600',
        fontSize: 13,
        textAlign: 'center'
    },
    checkboxRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10
    },
    checkbox: {
        width: 24,
        height: 24,
        borderRadius: 6,
        borderWidth: 2,
        borderColor: 'rgba(255,255,255,0.2)',
        alignItems: 'center',
        justifyContent: 'center'
    },
    checkboxActive: {
        borderColor: '#af25f4',
        backgroundColor: '#af25f4'
    },
    checkboxLabel: {
        color: '#ffffff',
        fontSize: 16
    },
    prefGrid: {
        flexDirection: 'row',
        gap: 8
    },
    durationGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 10
    },
    durationPill: {
        paddingHorizontal: 16,
        paddingVertical: 12,
        borderRadius: 14,
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.1)',
        backgroundColor: 'rgba(255,255,255,0.03)'
    },
    activeDurationPill: {
        borderColor: '#af25f4',
        backgroundColor: 'rgba(175, 37, 244, 0.14)'
    },
    durationPillText: {
        color: '#94a3b8',
        fontWeight: '700',
        fontSize: 12
    },
    activeDurationPillText: {
        color: '#ffffff'
    },
    prefBtn: {
        flex: 1,
        paddingVertical: 14,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.1)',
        alignItems: 'center'
    },
    activePrefBtn: {
        borderColor: '#af25f4',
        backgroundColor: '#af25f4'
    },
    prefBtnText: {
        color: '#94a3b8',
        fontWeight: '700',
        fontSize: 10
    },
    activePrefBtnText: {
        color: '#ffffff'
    },
    previewCard: {
        padding: 24,
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.1)'
    },
    previewHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 16
    },
    typeBadge: {
        paddingHorizontal: 12,
        paddingVertical: 4,
        borderRadius: 20,
        backgroundColor: '#af25f4'
    },
    typeBadgeText: {
        color: '#fff',
        fontSize: 10,
        fontWeight: '900'
    },
    urgentBadge: {
        paddingHorizontal: 10,
        paddingVertical: 4,
        borderRadius: 20,
        backgroundColor: '#ef4444'
    },
    urgentBadgeText: {
        color: '#fff',
        fontSize: 10,
        fontWeight: '900'
    },
    previewPrice: {
        fontSize: 24,
        fontWeight: '800',
        color: '#ffffff'
    },
    previewTitle: {
        fontSize: 22,
        fontWeight: '700',
        color: '#ffffff',
        marginBottom: 8
    },
    previewDesc: {
        fontSize: 14,
        color: '#94a3b8',
        lineHeight: 20,
        marginBottom: 20
    },
    previewMeta: {
        fontSize: 13,
        color: '#cbd5e1',
        lineHeight: 18,
        marginBottom: 10
    },
    reviewImages: {
        marginBottom: 16
    },
    reviewImage: {
        width: 72,
        height: 72,
        borderRadius: 10,
        marginRight: 8
    },
    reviewDetails: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 12,
        marginBottom: 4
    },
    errorBanner: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        paddingHorizontal: 14,
        paddingVertical: 10,
        marginBottom: 6,
        borderRadius: 10,
        backgroundColor: 'rgba(239, 68, 68, 0.14)'
    },
    errorBannerText: {
        flex: 1,
        color: '#fca5a5',
        fontSize: 13
    },
    previewFooter: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        borderTopWidth: 1,
        borderTopColor: 'rgba(255,255,255,0.05)',
        paddingTop: 16
    },
    footerInfo: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6
    },
    footerInfoText: {
        color: '#64748b',
        fontSize: 12
    },
    modalHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: 20,
        borderBottomWidth: 1,
        borderBottomColor: 'rgba(255,255,255,0.05)'
    },
    modalTitle: {
        color: '#ffffff',
        fontSize: 18,
        fontWeight: '700'
    },
    confirmModalBtn: {
        backgroundColor: '#af25f4',
        padding: 20,
        alignItems: 'center'
    },
    confirmModalBtnText: {
        color: '#ffffff',
        fontWeight: '700',
        fontSize: 16
    },
});

export default CreatePostScreen;
