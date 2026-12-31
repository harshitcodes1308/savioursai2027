import { useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { BackHandler, Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { ArrowRight, House, Menu } from 'lucide-react-native';
import { getCurrentUser, refreshSession, type MobileUser } from './src/auth';
import { colors as c } from './src/theme';
import AuthScreen from './src/AuthScreen';
import OnboardingScreen from './src/OnboardingScreen';
import TodayScreen from './src/TodayScreen';
import PlannerScreen from './src/PlannerScreen';
import PracticeScreen from './src/PracticeScreen';
import LibraryScreen from './src/LibraryScreen';
import ExploreScreen from './src/ExploreScreen';
import FocusScreen from './src/FocusScreen';
import ProfileScreen from './src/ProfileScreen';
import MasteryScreen from './src/MasteryScreen';
import RoadmapScreen from './src/RoadmapScreen';
import PurchaseScreen, { type PurchaseBook } from './src/PurchaseScreen';
import FeatureDrawer, { featureLabels, type Feature } from './src/FeatureDrawer';
import PoliciesScreen from './src/PoliciesScreen';

const slides = [
  { eyebrow: 'ONE PLACE TO PREPARE', title: 'Boards feel easier with a plan.', body: 'Know what to study today, practise what matters, and see your progress in one calm space.' },
  { eyebrow: 'PRACTISE WITH PURPOSE', title: 'Go from chapter to confidence.', body: 'Build custom tests from ICSE question banks and see how you improve.' },
  { eyebrow: 'YOUR STUDY COMPANION', title: 'Keep moving, one session at a time.', body: 'Bring your Sidekick books, study flow, and focus sessions into the same routine.' },
] as const;

export default function App() {
  const [booting, setBooting] = useState(true);
  const [seenIntro, setSeenIntro] = useState(false);
  const [introStep, setIntroStep] = useState(0);
  const [user, setUser] = useState<MobileUser | null>(null);
  const [feature, setFeature] = useState<Feature>('dashboard');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [purchaseOpen, setPurchaseOpen] = useState(false);
  const [purchaseBook, setPurchaseBook] = useState<PurchaseBook | null>(null);
  const [purchaseVersion, setPurchaseVersion] = useState(0);

  useEffect(() => {
    let alive = true;
    void Promise.all([AsyncStorage.getItem('saviours.intro.v1'), refreshSession()]).then(([seen, session]) => {
      if (alive) { setSeenIntro(Boolean(seen) || Boolean(session)); setUser(session); setBooting(false); }
    }).catch(() => { if (alive) setBooting(false); });
    return () => { alive = false; };
  }, []);
  useEffect(() => {
    const handler = BackHandler.addEventListener('hardwareBackPress', () => {
      if (drawerOpen) { setDrawerOpen(false); return true; }
      if (purchaseOpen) { setPurchaseOpen(false); return true; }
      if (feature !== 'dashboard') { setFeature('dashboard'); return true; }
      return false;
    });
    return () => handler.remove();
  }, [drawerOpen, purchaseOpen, feature]);

  function completeIntro() { void AsyncStorage.setItem('saviours.intro.v1', '1'); setSeenIntro(true); }
  function showUpgrade(book?: PurchaseBook) { setDrawerOpen(false); setPurchaseBook(book || null); setPurchaseOpen(true); }
  function purchaseComplete() { setPurchaseOpen(false); setPurchaseBook(null); setPurchaseVersion(value => value + 1); setUser(getCurrentUser()); }
  function navigate(next: Feature) { setFeature(next); setDrawerOpen(false); }

  function renderFeature() {
    switch (feature) {
      case 'dashboard': return <TodayScreen onNavigate={navigate} />;
      case 'smartPlanner': return <PlannerScreen onBack={() => navigate('dashboard')} />;
      case 'customiseTest': return <PracticeScreen onUpgrade={showUpgrade} />;
      case 'competencyTest': return <MasteryScreen standalone initialTab="competency" onUpgrade={showUpgrade} />;
      case 'numericalMastery': return <MasteryScreen standalone initialTab="numericals" onUpgrade={showUpgrade} />;
      case 'flipTheQuestion': return <MasteryScreen standalone initialTab="flip" onUpgrade={showUpgrade} />;
      case 'studyFlow': return <LibraryScreen standalone key={`${feature}:${purchaseVersion}`} initialTab="study" onUpgrade={showUpgrade} />;
      case 'sidekickEbooks': return <LibraryScreen standalone key={`${feature}:${purchaseVersion}`} initialTab="ebooks" onUpgrade={showUpgrade} />;
      case 'videoLectures': return <ExploreScreen standalone initialMode="videos" onUpgrade={showUpgrade} />;
      case 'chronoScroll': return <ExploreScreen standalone initialMode="chrono" onUpgrade={showUpgrade} />;
      case 'guessPapers': return <ExploreScreen standalone initialMode="guess" onUpgrade={showUpgrade} />;
      case 'monthlyMission': return <RoadmapScreen standalone initialSection="mission" onUpgrade={showUpgrade} />;
      case 'preboard60': return <RoadmapScreen standalone initialSection="preboard" onUpgrade={showUpgrade} />;
      case 'preboardReady': return <RoadmapScreen standalone initialSection="ready" onUpgrade={showUpgrade} />;
      case 'focusMode': return null;
      case 'profile': return <ProfileScreen key={purchaseVersion} onBuy={() => showUpgrade()} onLogout={() => { setUser(null); navigate('dashboard'); }} />;
      case 'policies': return <PoliciesScreen />;
    }
  }

  return <SafeAreaProvider><SafeAreaView style={s.safe} edges={['top', 'bottom']}><StatusBar style="light" />
    {booting ? <View style={s.splash}><Image source={require('./assets/android-icon-foreground.png')} style={s.splashLogo} /><Text style={s.splashText}>SAVIOURS AI</Text></View>
      : !seenIntro && !user ? <ScrollView contentContainerStyle={s.intro}>
        <View style={s.introBrand}><Image source={require('./assets/android-icon-foreground.png')} style={s.brandIcon} /><Text style={s.brandText}>SAVIOURS AI</Text></View>
        <View style={s.art}><Image source={require('./assets/android-icon-foreground.png')} style={s.artIcon} /></View>
        <View style={s.introRow}><Text style={s.eyebrow}>{slides[introStep].eyebrow}</Text><Text style={s.marker}>0{introStep + 1} / 03</Text></View>
        <Text style={s.introTitle}>{slides[introStep].title}</Text><Text style={s.introBody}>{slides[introStep].body}</Text>
        <View style={s.progress}>{slides.map((_, index) => <View key={index} style={[s.segment, index <= introStep && s.segmentActive]} />)}</View>
        <Pressable accessibilityRole="button" style={s.introButton} onPress={() => introStep < slides.length - 1 ? setIntroStep(introStep + 1) : completeIntro()}><Text style={s.introButtonText}>{introStep < slides.length - 1 ? 'Continue' : 'Get started'}</Text><ArrowRight color={c.background} size={20} /></Pressable>
        {introStep > 0 && <Pressable accessibilityRole="button" onPress={() => setIntroStep(introStep - 1)} style={s.back}><Text style={s.backText}>Back</Text></Pressable>}
      </ScrollView>
      : !user ? <AuthScreen onSuccess={setUser} />
      : !user.onboardingComplete ? <OnboardingScreen user={user} onComplete={setUser} onLogout={() => setUser(null)} />
      : <View style={{ flex: 1 }}>
        <View style={s.appHeader}>
          {!purchaseOpen ? <Pressable accessibilityRole="button" accessibilityLabel="Open features menu" onPress={() => setDrawerOpen(true)} style={s.menuButton}><Menu color={c.cyan} size={21} /><Text style={s.menuText}>Menu</Text></Pressable> : <View style={s.menuButton} />}
          <Text style={s.headerTitle} numberOfLines={1}>{purchaseOpen ? 'Saviours AI' : featureLabels[feature]}</Text>
          {!purchaseOpen && feature !== 'dashboard' ? <Pressable accessibilityRole="button" accessibilityLabel="Dashboard" onPress={() => navigate('dashboard')} style={s.homeButton}><House color={c.secondary} size={19} /></Pressable> : <View style={s.homeButton} />}
        </View>
        <View style={{ flex: 1 }}>{purchaseOpen ? <PurchaseScreen book={purchaseBook} onBack={() => setPurchaseOpen(false)} onSuccess={purchaseComplete} /> : <>
          <View style={{ flex: 1, display: feature === 'focusMode' ? 'none' : 'flex' }} key={feature}>{renderFeature()}</View>
          <View style={{ flex: 1, display: feature === 'focusMode' ? 'flex' : 'none' }}><FocusScreen onUpgrade={showUpgrade} /></View>
        </>}</View>
        {drawerOpen && !purchaseOpen && <FeatureDrawer selected={feature} paid={user.planType === 'PRO' || user.planType === 'BUNDLE'} userName={user.name} userEmail={user.email} onClose={() => setDrawerOpen(false)} onSelect={navigate} onUpgrade={() => showUpgrade()} />}
      </View>}
  </SafeAreaView></SafeAreaProvider>;
}
const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: c.background },
  splash: { flex: 1, alignItems: 'center', justifyContent: 'center' }, splashLogo: { width: 116, height: 116 }, splashText: { color: c.text, fontSize: 13, fontWeight: '800', letterSpacing: 2.3, marginTop: 10 },
  intro: { flexGrow: 1, paddingHorizontal: 24, paddingBottom: 28 }, introBrand: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 75 },
  brandIcon: { width: 36, height: 36 }, brandText: { color: c.text, fontSize: 13, fontWeight: '800', letterSpacing: 2 },
  art: { height: 220, borderRadius: 25, borderWidth: 1, borderColor: c.border, backgroundColor: c.surface, alignItems: 'center', justifyContent: 'center', marginTop: 26, marginBottom: 38 },
  artIcon: { width: 180, height: 180 }, introRow: { flexDirection: 'row', justifyContent: 'space-between' },
  eyebrow: { color: c.cyan, fontSize: 11, fontWeight: '800', letterSpacing: 2 }, marker: { color: c.muted, fontSize: 12 },
  introTitle: { color: c.text, fontSize: 38, fontWeight: '800', lineHeight: 43, letterSpacing: -1.3, marginTop: 15 },
  introBody: { color: c.secondary, fontSize: 16, lineHeight: 25, marginTop: 16 },
  progress: { flexDirection: 'row', gap: 8, marginTop: 43, marginBottom: 20 }, segment: { flex: 1, height: 4, borderRadius: 4, backgroundColor: c.border }, segmentActive: { backgroundColor: c.cyan },
  introButton: { minHeight: 54, backgroundColor: c.cyan, borderRadius: 13, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20 },
  introButtonText: { color: c.background, fontSize: 16, fontWeight: '800' }, back: { alignItems: 'center', padding: 16 }, backText: { color: c.secondary, fontSize: 14 },
  appHeader: { minHeight: 58, borderBottomColor: c.border, borderBottomWidth: 1, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 15 },
  menuButton: { width: 72, minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 5 }, menuText: { color: c.cyan, fontSize: 12, fontWeight: '800' },
  headerTitle: { flex: 1, textAlign: 'center', color: c.text, fontSize: 14, fontWeight: '800' },
  homeButton: { width: 72, minHeight: 44, alignItems: 'flex-end', justifyContent: 'center', paddingRight: 5 },
});
