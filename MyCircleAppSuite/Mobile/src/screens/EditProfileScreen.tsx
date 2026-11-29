import React, { useState, useEffect } from 'react';
import { View, Text, TouchableOpacity, TextInput, ScrollView, Image, ActivityIndicator, StyleSheet, StatusBar } from 'react-native';
import { Alert } from '../utils/alert';
import { SafeAreaView } from 'react-native-safe-area-context';
import { launchImageLibrary } from 'react-native-image-picker';
import { ArrowLeft, Camera, User, MapPin, Briefcase, Phone, Check } from 'lucide-react-native';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { buildContactPhone, parseContactPhone, resolveAvatarUri } from '../utils/profileData';
import { ACCESSIBILITY_HIT_SLOP, accessibilityState } from '../utils/accessibility';

const EditProfileScreen = ({ navigation }: any) => {
    const auth = useAuth() as any;
    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [saving, setSaving] = useState(false);
    const [avatar, setAvatar] = useState<any>(null);
    const [profileAvatar, setProfileAvatar] = useState<string | null>(null);
    const [formData, setFormData] = useState({
        displayName: '',
        bio: '',
        location: '',
        skills: '',
        contactPhone: '',
        countryCode: '+91'
    });

    useEffect(() => {
        fetchProfile();
    }, []);

    const fetchProfile = async () => {
        setLoading(true);
        setLoadError(null);
        try {
            const res = await api.get('/user/profile');
            const { displayName, bio, location, skills } = res.data;
            const phoneParts = parseContactPhone(res.data.contactPhone);
            setFormData({
                displayName: displayName || '',
                bio: bio || '',
                location: location || '',
                skills: skills ? skills.join(', ') : '',
                contactPhone: phoneParts.number,
                countryCode: phoneParts.countryCode,
            });
            setProfileAvatar(res.data.avatar || null);
            setAvatar(null);
            setLoading(false);
        } catch (err) {
            console.error(err);
            setLoadError('Could not load your profile. Please retry before making changes.');
            setLoading(false);
        }
    };

    const pickImage = async () => {
        const result = await launchImageLibrary({
            mediaType: 'photo',
            quality: 0.8,
            selectionLimit: 1,
        });

        if (result.assets && result.assets[0]) {
            setAvatar({
                uri: result.assets[0].uri,
                name: result.assets[0].fileName || `avatar_${Date.now()}.jpg`,
                type: result.assets[0].type || 'image/jpeg',
            });
        }
    };



    const handleSave = async () => {
        if (loadError) return;
        setSaving(true);
        try {
            const formDataToSend = new FormData();

            // Add avatar if selected
            if (avatar) {
                formDataToSend.append('avatar', avatar as any);
            }

            // Add other fields
            formDataToSend.append('displayName', formData.displayName);
            formDataToSend.append('bio', formData.bio);
            formDataToSend.append('location', formData.location);
            // The user model stores one canonical contactPhone; do not send duplicate fields.
            formDataToSend.append('contactPhone', buildContactPhone(formData.countryCode, formData.contactPhone));

            const skillsArray = formData.skills.split(',').map(s => s.trim()).filter(s => s !== '');
            skillsArray.forEach(skill => {
                formDataToSend.append('skills[]', skill);
            });

            await api.put('/user/profile', formDataToSend, {
                headers: {
                    'Content-Type': 'multipart/form-data',
                },
            });

            Alert.alert("Success", "Profile updated successfully!");
            navigation.goBack();
        } catch (err) {
            console.error(err);
            const serverMsg = (err as any)?.response?.data?.msg || (err as any)?.response?.data?.error;
            Alert.alert("Error", serverMsg || "Failed to update profile");
        } finally {
            setSaving(false);
        }
    };

    if (loading) return (
        <View style={styles.loadingContainer}>
            <ActivityIndicator color="#af25f4" size="large" />
        </View>
    );

    if (loadError) return (
        <SafeAreaView style={styles.container}>
            <View style={styles.loadErrorContainer}>
                <Text style={styles.loadErrorText}>{loadError}</Text>
                <TouchableOpacity
                    style={styles.retryButton}
                    onPress={fetchProfile}
                    accessibilityRole="button"
                    accessibilityLabel="Retry loading profile"
                    hitSlop={ACCESSIBILITY_HIT_SLOP}
                >
                    <Text style={styles.retryButtonText}>Retry</Text>
                </TouchableOpacity>
            </View>
        </SafeAreaView>
    );

    return (
        <SafeAreaView style={styles.container}>
            <StatusBar barStyle="light-content" />
            
            {/* Modern Gradient Background */}
            <View pointerEvents="none" style={styles.backgroundGradient}>
                <View style={[styles.gradientLayer, { backgroundColor: '#0a0a0a' }]} />
                <View style={[styles.gradientLayer, { backgroundColor: '#1a1a2e', opacity: 0.8 }]} />
                <View style={[styles.gradientLayer, { backgroundColor: '#16213e', opacity: 0.6 }]} />
            </View>

            {/* Header */}
            <Animated.View entering={FadeInDown.delay(100).duration(600).springify()} style={styles.header}>
                <View style={styles.headerLeft}>
                    <TouchableOpacity
                        onPress={() => navigation.goBack()}
                        accessibilityRole="button"
                        accessibilityLabel="Go back"
                        hitSlop={ACCESSIBILITY_HIT_SLOP}
                        style={styles.backButton}
                    >
                        <ArrowLeft size={24} color="#ffffff" />
                    </TouchableOpacity>
                    <Text style={styles.headerTitleMain}>Edit Profile</Text>
                </View>
                <TouchableOpacity
                    onPress={handleSave}
                    disabled={saving || !!loadError}
                    accessibilityRole="button"
                    accessibilityLabel="Save profile"
                    accessibilityState={accessibilityState(undefined, saving || !!loadError)}
                    hitSlop={ACCESSIBILITY_HIT_SLOP}
                    style={styles.saveButton}
                >
                    {saving ? (
                        <ActivityIndicator size="small" color="#ffffff" />
                    ) : (
                        <View style={styles.saveBtnInner}>
                            <Check size={20} color="#ffffff" />
                            <Text style={styles.saveText}>Save</Text>
                        </View>
                    )}
                </TouchableOpacity>
            </Animated.View>

            <ScrollView style={styles.scrollView} contentContainerStyle={{ paddingBottom: 60 }}>
                <Animated.View entering={FadeInDown.delay(100).springify()} style={styles.avatarSection}>
                    <View style={styles.avatarWrapper}>
                        <View style={styles.avatarContainer}>
                            <Image
                                source={{ uri: resolveAvatarUri(
                                    avatar?.uri || profileAvatar,
                                    auth?.user?.avatar,
                                    formData.displayName || auth?.user?.displayName
                                ) }}
                                style={styles.avatarImage}
                            />
                        </View>
                        <TouchableOpacity
                            style={styles.cameraButton}
                            onPress={pickImage}
                            accessibilityRole="button"
                            accessibilityLabel="Change profile photo"
                            hitSlop={ACCESSIBILITY_HIT_SLOP}
                        >
                            <Camera size={20} color="#ffffff" />
                        </TouchableOpacity>
                    </View>
                    <Text style={styles.changePictureText}>TAP TO CHANGE IMAGE</Text>
                </Animated.View>

                <View style={styles.formContainer}>
                    <Animated.View entering={FadeInDown.delay(200).springify()}>
                        <View style={styles.formSection}>
                            <View style={styles.inputGroup}>
                                <Text style={styles.label}>DISPLAY NAME</Text>
                                <View style={styles.inputWrapper}>
                                    <User size={20} color="#64748b" />
                                    <TextInput
                                        style={styles.input}
                                        value={formData.displayName}
                                        onChangeText={(text) => setFormData(prev => ({ ...prev, displayName: text }))}
                                        placeholder="Display Name"
                                        placeholderTextColor="#64748b"
                                    />
                                </View>
                            </View>

                            <View style={styles.inputGroup}>
                                <Text style={styles.label}>PHONE NUMBER</Text>
                                <View style={styles.phoneContainer}>
                                    <View style={styles.countryCode}>
                                        <Text style={styles.countryCodeText}>{formData.countryCode}</Text>
                                    </View>
                                    <View style={[styles.inputWrapper, { flex: 1 }]}>
                                        <Phone size={20} color="#64748b" />
                                        <TextInput
                                            style={styles.input}
                                            value={formData.contactPhone}
                                            onChangeText={(text) => setFormData(prev => ({ ...prev, contactPhone: text.replace(/[^0-9]/g, '') }))}
                                            placeholder="Phone Number"
                                            placeholderTextColor="#64748b"
                                            keyboardType="phone-pad"
                                        />
                                    </View>
                                </View>
                            </View>
                        </View>
                    </Animated.View>

                    <Animated.View entering={FadeInDown.delay(300).springify()}>
                        <View style={styles.formSection}>
                            <View style={styles.inputGroup}>
                                <Text style={styles.label}>BIO</Text>
                                <View style={[styles.inputWrapper, styles.textAreaWrapper]}>
                                    <TextInput
                                        style={[styles.input, styles.textArea]}
                                        value={formData.bio}
                                        onChangeText={(text) => setFormData(prev => ({ ...prev, bio: text }))}
                                        placeholder="Tell us about yourself..."
                                        placeholderTextColor="#64748b"
                                        multiline
                                        numberOfLines={4}
                                        textAlignVertical="top"
                                    />
                                </View>
                            </View>
                        </View>
                    </Animated.View>

                    <Animated.View entering={FadeInDown.delay(400).springify()}>
                        <View style={styles.formSection}>
                            <View style={styles.inputGroup}>
                                <Text style={styles.label}>LOCATION</Text>
                                <View style={styles.inputWrapper}>
                                    <MapPin size={20} color="#64748b" />
                                    <TextInput
                                        style={styles.input}
                                        value={formData.location}
                                        onChangeText={(text) => setFormData(prev => ({ ...prev, location: text }))}
                                        placeholder="City, Country"
                                        placeholderTextColor="#64748b"
                                    />
                                </View>
                            </View>

                            <View style={styles.inputGroup}>
                                <Text style={styles.label}>SKILLS</Text>
                                <View style={styles.inputWrapper}>
                                    <Briefcase size={20} color="#64748b" />
                                    <TextInput
                                        style={styles.input}
                                        value={formData.skills}
                                        onChangeText={(text) => setFormData(prev => ({ ...prev, skills: text }))}
                                        placeholder="Design, React, Painting"
                                        placeholderTextColor="#64748b"
                                    />
                                </View>
                            </View>
                        </View>
                    </Animated.View>
                </View>
            </ScrollView>
        </SafeAreaView>
    );
};

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#0a0a0a',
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
    loadingContainer: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        backgroundColor: '#0a0a0a',
    },
    loadErrorContainer: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        padding: 24,
    },
    loadErrorText: {
        color: '#ffffff',
        fontSize: 15,
        textAlign: 'center',
        marginBottom: 16,
    },
    retryButton: {
        backgroundColor: '#af25f4',
        borderRadius: 12,
        paddingVertical: 10,
        paddingHorizontal: 24,
    },
    retryButtonText: {
        color: '#ffffff',
        fontWeight: '700',
    },
    header: {
        paddingHorizontal: 16,
        paddingTop: 12,
        paddingBottom: 12,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        zIndex: 10,
    },
    headerLeft: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    backButton: {
        width: 44,
        height: 44,
        borderRadius: 22,
        backgroundColor: 'rgba(255,255,255,0.1)',
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.2)',
        marginRight: 16,
    },
    headerTitleMain: {
        fontSize: 20,
        fontWeight: '800',
        color: '#ffffff',
        letterSpacing: -0.5,
    },
    saveButton: {
        backgroundColor: '#af25f4',
        paddingHorizontal: 16,
        paddingVertical: 10,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.2)',
    },
    saveBtnInner: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
    },
    saveText: {
        color: '#ffffff',
        fontWeight: '700',
        fontSize: 14,
        textTransform: 'uppercase',
        letterSpacing: 1,
    },
    scrollView: {
        flex: 1,
        paddingHorizontal: 16,
    },
    avatarSection: {
        alignItems: 'center',
        marginVertical: 24,
    },
    avatarWrapper: {
        position: 'relative',
    },
    avatarContainer: {
        width: 140,
        height: 140,
        borderRadius: 70,
        backgroundColor: 'rgba(255,255,255,0.05)',
        borderWidth: 2,
        borderColor: 'rgba(255,255,255,0.1)',
        padding: 4,
    },
    avatarImage: {
        width: '100%',
        height: '100%',
        borderRadius: 66,
    },
    cameraButton: {
        position: 'absolute',
        bottom: 5,
        right: 5,
        width: 44,
        height: 44,
        borderRadius: 22,
        backgroundColor: '#af25f4',
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 3,
        borderColor: '#0a0a0a',
    },
    changePictureText: {
        marginTop: 16,
        fontSize: 10,
        fontWeight: '700',
        color: '#94a3b8',
        letterSpacing: 2,
    },
    formContainer: {
        gap: 20,
    },
    formSection: {
        padding: 20,
        backgroundColor: 'rgba(255,255,255,0.05)',
        borderRadius: 16,
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.1)',
    },
    inputGroup: {
        marginBottom: 20,
    },
    label: {
        fontSize: 11,
        fontWeight: '700',
        color: '#94a3b8',
        letterSpacing: 1.5,
        marginBottom: 10,
        marginLeft: 4,
    },
    inputWrapper: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: 'rgba(255,255,255,0.05)',
        borderRadius: 16,
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.1)',
        paddingHorizontal: 16,
        height: 56,
    },
    textAreaWrapper: {
        height: 120,
        paddingVertical: 12,
    },
    input: {
        flex: 1,
        marginLeft: 12,
        fontSize: 16,
        color: '#ffffff',
        fontWeight: '500',
    },
    textArea: {
        marginLeft: 0,
        height: '100%',
    },
    phoneContainer: {
        flexDirection: 'row',
        gap: 12,
    },
    countryCode: {
        width: 70,
        height: 56,
        borderRadius: 16,
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.1)',
        backgroundColor: 'rgba(255,255,255,0.05)',
        justifyContent: 'center',
        alignItems: 'center',
    },
    countryCodeText: {
        fontWeight: '700',
        fontSize: 16,
        color: '#ffffff',
    },
});

export default EditProfileScreen;
