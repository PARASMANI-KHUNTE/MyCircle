import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { MainTabParamList } from './types';

import FeedScreen from '../screens/FeedScreen';
import RequestsScreen from '../screens/RequestsScreen';
import ProfileScreen from '../screens/ProfileScreen';
import CreatePostScreen from '../screens/CreatePostScreen';
import ModernTabBar from './ModernTabBar';

const Tab = createBottomTabNavigator<MainTabParamList>();

const MainTabs = () => (
    <Tab.Navigator
        tabBar={(props) => <ModernTabBar {...props} />}
        screenOptions={{
            headerShown: false,
            tabBarShowLabel: false,
            tabBarStyle: {
                position: 'absolute',
                backgroundColor: 'transparent',
                elevation: 0,
                borderTopWidth: 0,
            },
        }}
    >
        <Tab.Screen name="Feed" component={FeedScreen} />
        <Tab.Screen
            name="MapView"
            component={FeedScreen}
            initialParams={{ viewMode: 'map' }}
        />
        <Tab.Screen
            name="CreatePost"
            component={CreatePostScreen}
            options={{ tabBarStyle: { display: 'none' } }}
        />
        <Tab.Screen name="Requests" component={RequestsScreen} />
        <Tab.Screen name="Profile" component={ProfileScreen} />
    </Tab.Navigator>
);

export default MainTabs;
