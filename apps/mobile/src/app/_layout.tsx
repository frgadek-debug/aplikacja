import '../i18n';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { ThemeProvider, useIsDark, useTheme } from '../theme/ThemeProvider';
import { fonts } from '../theme/tokens';

void SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const [loaded, error] = useFonts({
    [fonts.regular]: require('../../assets/fonts/Geologica-Regular.ttf'),
    [fonts.medium]: require('../../assets/fonts/Geologica-Medium.ttf'),
    [fonts.semibold]: require('../../assets/fonts/Geologica-SemiBold.ttf'),
    [fonts.bold]: require('../../assets/fonts/Geologica-Bold.ttf'),
    [fonts.displaySemibold]: require('../../assets/fonts/GeologicaSharp-SemiBold.ttf'),
    [fonts.displayBold]: require('../../assets/fonts/GeologicaSharp-Bold.ttf'),
  });

  useEffect(() => {
    if (loaded || error) void SplashScreen.hideAsync();
  }, [loaded, error]);

  if (!loaded && !error) return null;

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <ThemeProvider>
        <Root />
      </ThemeProvider>
    </GestureHandlerRootView>
  );
}

function Root() {
  const t = useTheme();
  const dark = useIsDark();
  return (
    <>
      <StatusBar style={dark ? 'light' : 'dark'} />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: t.ground } }} />
    </>
  );
}
