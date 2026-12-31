import { useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { BackHandler, Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { BookOpen, CalendarDays, Compass, Crosshair, House, Route, Sparkles, Timer, UserRound } from 'lucide-react-native';
import { refreshSession, type MobileUser } from './src/auth';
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

type Tab = 'today' | 'practice' | 'mastery' | 'library' | 'explore' | 'roadmap' | 'focus' | 'profile';
const tabs = [
  { key: 'today', label: 'Today', icon: House },
  { key: 'practice', label: 'Practice', icon: Crosshair },
  { key: 'mastery', label: 'Mastery', icon: Sparkles },
  { key: 'library', label: 'Library', icon: BookOpen },
  { key: 'explore', label: 'Explore', icon: Compass },
  { key: 'roadmap', label: 'Roadmap', icon: Route },
  { key: 'focus', label: 'Focus', icon: Timer },
  { key: 'profile', label: 'Profile', icon: UserRound },
] as const;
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
  const [tab, setTab] = useState<Tab>('today');
  const [plannerOpen, setPlannerOpen] = useState(false);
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
      if (purchaseOpen) { setPurchaseOpen(false); return true; }
      if (plannerOpen) { setPlannerOpen(false); return true; }
      if (tab !== 'today') { setTab('today'); return true; }
      return false;
    });
    return () => handler.remove();
  }, [plannerOpen, purchaseOpen, tab]);

  function completeIntro() { void AsyncStorage.setItem('saviours.intro.v1', '1'); setSeenIntro(true); }
  function showUpgrade(book?: PurchaseBook) { setPlannerOpen(false); setPurchaseBook(book || null); setPurchaseOpen(true); }
  function purchaseComplete() { setPurchaseOpen(false); setPurchaseBook(null); setPurchaseVersion(value => value + 1); }

  return <SafeAreaProvider><SafeAreaView style={s.safe} edges={['top', 'bottom']}><StatusBar style="light" />
    {booting ? <View style={s.splash}><Image source={require('./assets/android-icon-foreground.png')} style={s.splashLogo} /><Text style={s.splashText}>SAVIOURS AI</Text></View>
      : !seenIntro && !user ? <ScrollView contentContainerStyle={s.intro}>
        <View style={s.introBrand}><Image source={require('./assets/android-icon-foreground.png')} style={s.brandIcon} /><Text style={s.brandText}>SAVIOURS AI</Text></View>
        <View style={s.art}><Image source={require('./assets/android-icon-foreground.png')} style={s.artIcon} /></View>
        <View style={s.introRow}><Text style={s.eyebrow}>{slides[introStep].eyebrow}</Text><Text style={s.marker}>0{introStep + 1} / 03</Text></View>
        <Text style={s.introTitle}>{slides[introStep].title}</Text><Text style={s.introBody}>{slides[introStep].body}</Text>
        <View style={s.progress}>{slides.map((_, index) => <View key={index} style={[s.segment, index <= introStep && s.segmentActive]} />)}</View>
        <Pressable accessibilityRole="button" style={s.introButton} onPress={() => introStep < slides.length - 1 ? setIntroStep(introStep + 1) : completeIntro()}><Text style={s.introButtonText}>{introStep < slides.length - 1 ? 'Continue' : 'Get started'}</Text><Text style={s.introButtonText}>→</Text></Pressable>
        {introStep > 0 && <Pressable accessibilityRole="button" onPress={() => setIntroStep(introStep - 1)} style={s.back}><Text style={s.backText}>Back</Text></Pressable>}
      </ScrollView>
      : !user ? <AuthScreen onSuccess={setUser} />
      : !user.onboardingComplete ? <OnboardingScreen user={user} onComplete={setUser} onLogout={() => setUser(null)} />
      : <View style={{ flex: 1 }}>
        <View style={s.appHeader}><View style={s.headerBrand}><Image source={require('./assets/android-icon-foreground.png')} style={s.headerLogo} /><Text style={s.headerName}>SAVIOURS AI</Text></View>{tab === 'today' && !purchaseOpen && <Pressable accessibilityRole="button" onPress={() => setPlannerOpen(!plannerOpen)} style={s.plannerAction}><CalendarDays color={c.cyan} size={17} /><Text style={s.plannerText}>{plannerOpen ? 'Today' : 'Planner'}</Text></Pressable>}</View>
        <View style={{ flex: 1 }}>
          {purchaseOpen ? <PurchaseScreen book={purchaseBook} onBack={() => setPurchaseOpen(false)} onSuccess={purchaseComplete} /> : plannerOpen ? <PlannerScreen onBack={() => setPlannerOpen(false)} /> : <>
            <View style={[s.tabPage, tab !== 'today' && s.hidden]}><TodayScreen onNavigate={setTab} /></View>
            <View style={[s.tabPage, tab !== 'practice' && s.hidden]}><PracticeScreen onUpgrade={showUpgrade} /></View>
            <View style={[s.tabPage, tab !== 'mastery' && s.hidden]}><MasteryScreen onUpgrade={showUpgrade} /></View>
            <View style={[s.tabPage, tab !== 'library' && s.hidden]}><LibraryScreen key={purchaseVersion} onUpgrade={showUpgrade} /></View>
            <View style={[s.tabPage, tab !== 'explore' && s.hidden]}><ExploreScreen onUpgrade={showUpgrade} /></View>
            <View style={[s.tabPage, tab !== 'roadmap' && s.hidden]}><RoadmapScreen onUpgrade={showUpgrade} /></View>
            <View style={[s.tabPage, tab !== 'focus' && s.hidden]}><FocusScreen onUpgrade={showUpgrade} /></View>
            <View style={[s.tabPage, tab !== 'profile' && s.hidden]}><ProfileScreen key={purchaseVersion} onBuy={() => showUpgrade()} onLogout={() => { setUser(null); setTab('today'); }} /></View>
          </>}
        </View>
        {!purchaseOpen && <ScrollView horizontal showsHorizontalScrollIndicator={false} style={s.tabBar} contentContainerStyle={s.tabBarContent}>{tabs.map(item => { const Icon = item.icon; return <Pressable key={item.key} accessibilityRole="tab" accessibilityState={{ selected: tab === item.key }} onPress={() => { setPlannerOpen(false); setTab(item.key); }} style={s.tabItem}><Icon color={tab === item.key ? c.cyan : c.muted} size={20} strokeWidth={tab === item.key ? 2.5 : 1.8} /><Text style={[s.tabLabel, tab === item.key && s.tabSelected]}>{item.label}</Text></Pressable>; })}</ScrollView>}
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
  appHeader: { minHeight: 58, borderBottomColor: c.border, borderBottomWidth: 1, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20 },
  headerBrand: { flexDirection: 'row', alignItems: 'center', gap: 7 }, headerLogo: { width: 31, height: 31 }, headerName: { color: c.text, fontSize: 12, fontWeight: '800', letterSpacing: 1.8 },
  plannerAction: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 8, paddingHorizontal: 10, borderWidth: 1, borderColor: c.border, borderRadius: 11 }, plannerText: { color: c.cyan, fontSize: 12, fontWeight: '700' },
  tabPage: { flex: 1 }, hidden: { display: 'none' },
  tabBar: { flexGrow: 0, borderTopWidth: 1, borderTopColor: c.border, backgroundColor: c.surface },
  tabBarContent: { alignItems: 'center', paddingHorizontal: 4 },
  tabItem: { width: 72, alignItems: 'center', justifyContent: 'center', gap: 4, minHeight: 62 }, tabLabel: { color: c.muted, fontSize: 10, fontWeight: '700' }, tabSelected: { color: c.cyan },
});
