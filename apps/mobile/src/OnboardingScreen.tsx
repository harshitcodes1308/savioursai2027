import { useEffect, useState } from 'react';
import { Image, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { ArrowLeft, ArrowRight, BookOpen, Check, CircleCheck, GraduationCap, LibraryBig, Quote, ShieldCheck, Sparkles, UserRound } from 'lucide-react-native';
import { api, authenticated } from './api';
import { getAccessToken, logout, refreshSession, type MobileUser } from './auth';
import { API_BASE_URL, colors as c } from './theme';
import PurchaseScreen from './PurchaseScreen';
import { Button, Card, ErrorText } from './ui';

type Step = 'welcome' | 'stories' | 'details' | 'plans' | 'ready';
const steps: Step[] = ['welcome', 'stories', 'details', 'plans', 'ready'];
const testimonials = [
  { quote: 'It helped me specifically in History, Geography and Maths. The only teaching community who really thought about our needs.', author: 'Sarthak Mehta · ICSE Class 10' },
  { quote: 'It gave me twisted questions which helped me do the same topics in a more difficult manner. That made all the difference.', author: 'Manntrra Pawar · ICSE Class 10' },
  { quote: 'They helped me in each and every way and also cleared all my doubts.', author: 'Abhyang Salve · ICSE Class 10' },
];

export default function OnboardingScreen({ user, onComplete, onLogout }: { user: MobileUser; onComplete: (user: MobileUser) => void; onLogout: () => void }) {
  const [step, setStep] = useState<Step>('welcome');
  const [name, setName] = useState(user.name || '');
  const [phone, setPhone] = useState('');
  const [purchaseType, setPurchaseType] = useState<'PRO' | 'EBOOK_BUNDLE' | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const firstName = name.trim().split(' ')[0] || 'student';

  useEffect(() => {
    void authenticated(() => api.dashboard.getProfile.query())
      .then(profile => { const saved = (profile as { phone?: string | null }).phone; if (saved) setPhone(saved); })
      .catch(() => { /* The form works without a prefill. */ });
  }, []);

  function go(next: Step) { setError(''); setStep(next); }
  function validate() {
    if (name.trim().length < 2) { setError('Please enter your name.'); return false; }
    if (phone.replace(/\D/g, '').length !== 10) { setError('Please enter a valid 10-digit phone number.'); return false; }
    return true;
  }
  async function finishProfile() {
    if (!validate()) { setStep('details'); return; }
    setBusy(true); setError('');
    try {
      async function send(token: string | null) {
        return fetch(`${API_BASE_URL}/api/mobile/auth/onboarding`, {
          method: 'POST', headers: { 'content-type': 'application/json', Authorization: `Bearer ${token || ''}` },
          body: JSON.stringify({ name: name.trim(), phone: phone.replace(/\D/g, '') }),
        });
      }
      let response = await send(getAccessToken());
      if (response.status === 401 && await refreshSession()) response = await send(getAccessToken());
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || 'Could not save your profile. Try again.');
      if (!await refreshSession()) { onLogout(); return; }
      go('ready');
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Could not finish setup.'); }
    finally { setBusy(false); }
  }

  if (purchaseType) return <PurchaseScreen selectedType={purchaseType} onBack={() => setPurchaseType(null)} onSuccess={() => { setPurchaseType(null); void finishProfile(); }} />;

  return <KeyboardAvoidingView style={s.root} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
    <ScrollView contentContainerStyle={s.scroll} keyboardShouldPersistTaps="handled">
      <View style={s.top}>
        {step !== 'welcome' && step !== 'ready' ? <Pressable accessibilityRole="button" accessibilityLabel="Previous step" onPress={() => go(steps[steps.indexOf(step) - 1])} style={s.back}><ArrowLeft color={c.cyan} size={20} /></Pressable> : <View style={s.back} />}
        <View style={s.brand}><Image source={require('../assets/android-icon-foreground.png')} style={s.logo} /><Text style={s.brandName}>SAVIOURS AI</Text></View>
        <Text style={s.count}>{String(steps.indexOf(step) + 1).padStart(2, '0')} / 05</Text>
      </View>
      <View style={s.progress}>{steps.map((item, index) => <View key={item} style={[s.segment, index <= steps.indexOf(step) && s.segmentActive]} />)}</View>

      {step === 'welcome' && <View style={s.center}>
        <View style={s.heroIcon}><Image source={require('../assets/android-icon-foreground.png')} style={s.heroLogo} /></View>
        <Text style={s.greeting}>Hello.</Text><Text style={s.namaste}>नमस्कार।</Text>
        <Text style={s.title}>Your Class 10 preparation starts here.</Text>
        <Text style={s.description}>A clear plan, focused practice, and the right study tools for every chapter.</Text>
        <Text style={s.personal}>Ready when you are, {firstName}.</Text>
        <Button label="Begin" icon={ArrowRight} onPress={() => go('stories')} style={s.primary} />
        <Text style={s.tagline}>Where preparation meets precision.</Text>
      </View>}

      {step === 'stories' && <View>
        <Text style={s.eyebrow}>WHAT STUDENTS ARE SAYING</Text><Text style={s.title}>Built around the way students learn.</Text>
        <Text style={s.description}>Hear from ICSE students who prepared with Saviours AI.</Text>
        {testimonials.map(item => <Card key={item.author} style={s.story}><Quote color={c.cyan} size={20} /><Text style={s.quote}>“{item.quote}”</Text><Text style={s.author}>{item.author}</Text></Card>)}
        <Button label="Continue" icon={ArrowRight} onPress={() => go('details')} style={s.primary} />
      </View>}

      {step === 'details' && <View>
        <View style={s.stepIcon}><UserRound color={c.cyan} size={23} /></View>
        <Text style={s.title}>A few quick details.</Text><Text style={s.description}>We'll use these to personalise your experience.</Text>
        <Text style={s.label}>Your name</Text><TextInput value={name} onChangeText={setName} autoComplete="name" placeholder="Your first name" placeholderTextColor={c.muted} style={s.input} returnKeyType="next" />
        <Text style={s.label}>Phone number</Text><TextInput value={phone} onChangeText={setPhone} autoComplete="tel" keyboardType="phone-pad" maxLength={15} placeholder="10-digit mobile number" placeholderTextColor={c.muted} style={s.input} returnKeyType="done" onSubmitEditing={() => { if (validate()) go('plans'); }} />
        <ErrorText message={error} /><Button label="Continue" icon={ArrowRight} onPress={() => { if (validate()) go('plans'); }} style={s.primary} />
      </View>}

      {step === 'plans' && <View>
        <Text style={s.eyebrow}>YOUR STUDY SPACE</Text><Text style={s.title}>Choose your plan.</Text>
        <Text style={s.description}>Start free, or unlock more with one payment. Your access works on Android and the website.</Text>
        {user.planType === 'PRO' || user.planType === 'BUNDLE' ? <Card style={s.plan}><View style={s.planHeading}><CircleCheck color={c.cyan} size={22} /><Text style={s.planName}>Your plan is active</Text></View><Text style={s.planDescription}>{user.planType === 'BUNDLE' ? 'Sidekick Bundle' : 'Saviours AI Pro'} is linked to your account.</Text><Button label="Continue with my plan" onPress={() => void finishProfile()} loading={busy} style={{ marginTop: 18 }} /></Card> : <>
          <Card style={s.plan}><View style={s.planHeading}><GraduationCap color={c.cyan} size={22} /><Text style={s.planName}>Free</Text><Text style={s.price}>₹0</Text></View><Text style={s.planDescription}>Start your prep without spending a rupee.</Text><PlanPoint text="Smart Planner" /><PlanPoint text="Monthly Mission" /><PlanPoint text="Dashboard & Subjects" /><Button label="Get Started Free" variant="secondary" onPress={() => void finishProfile()} loading={busy} style={{ marginTop: 18 }} /></Card>
          <Card style={s.plan}><View style={s.planHeading}><Sparkles color={c.cyan} size={22} /><Text style={s.planName}>Pro</Text><Text style={s.price}>₹99</Text></View><Text style={s.planDescription}>All premium study tools, in one plan. One-time payment.</Text><PlanPoint text="Everything in Free" /><PlanPoint text="Customise Test, Flip the Question, Focus Mode" /><PlanPoint text="ChronoScroll, Numerical Mastery, Guess Papers" /><Button label="Choose Pro" variant="secondary" onPress={() => setPurchaseType('PRO')} style={{ marginTop: 18 }} /></Card>
          <Card style={[s.plan, s.bundle]}><View style={s.planHeading}><LibraryBig color={c.cyan} size={22} /><Text style={s.planName}>Sidekick Bundle</Text><Text style={s.price}>₹299</Text></View><Text style={s.planDescription}>All 10 Sidekick e-books and the Pro plan, together. One-time payment.</Text><PlanPoint text="All 10 Sidekick e-books" /><PlanPoint text="Every upcoming Sidekick e-book" /><PlanPoint text="Pro plan included" /><Button label="Get the Bundle" onPress={() => setPurchaseType('EBOOK_BUNDLE')} style={{ marginTop: 18 }} /></Card>
        </>}
        <View style={s.secure}><ShieldCheck color={c.muted} size={17} /><Text style={s.secureText}>Payments are verified before access is granted.</Text></View><ErrorText message={error} />
      </View>}

      {step === 'ready' && <View style={s.center}>
        <View style={s.heroIcon}><Image source={require('../assets/android-icon-foreground.png')} style={s.heroLogo} /></View>
        <Text style={s.eyebrow}>YOUR WORKSPACE IS READY</Text><Text style={s.title}>Welcome to Saviours AI, {firstName}.</Text>
        <Text style={s.description}>Your plan, practice and progress are waiting for you.</Text>
        <View style={s.readyRow}><CircleCheck color={c.cyan} size={18} /><Text style={s.readyText}>Study space prepared</Text></View><View style={s.readyRow}><BookOpen color={c.cyan} size={18} /><Text style={s.readyText}>Your learning tools are ready</Text></View>
        <Button label="Enter Saviours AI" icon={ArrowRight} onPress={() => void refreshSession().then(synced => synced ? onComplete(synced) : onLogout())} style={s.primary} />
      </View>}

      {step !== 'ready' && <Pressable accessibilityRole="button" onPress={() => void logout().then(onLogout)} style={s.switchAccount}><Text style={s.switchText}>Use another account</Text></Pressable>}
    </ScrollView>
  </KeyboardAvoidingView>;
}

function PlanPoint({ text }: { text: string }) { return <View style={s.planPoint}><Check color={c.cyan} size={15} /><Text style={s.planPointText}>{text}</Text></View>; }

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: c.background }, scroll: { flexGrow: 1, paddingHorizontal: 23, paddingBottom: 36 },
  top: { minHeight: 72, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }, back: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' }, brand: { flexDirection: 'row', alignItems: 'center', gap: 6 }, logo: { width: 30, height: 30 }, brandName: { color: c.text, fontSize: 12, fontWeight: '800', letterSpacing: 1.5 }, count: { color: c.muted, fontSize: 11, fontWeight: '700' },
  progress: { flexDirection: 'row', gap: 6, marginBottom: 30 }, segment: { flex: 1, height: 3, borderRadius: 3, backgroundColor: c.border }, segmentActive: { backgroundColor: c.cyan },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', minHeight: 590 }, heroIcon: { width: 112, height: 112, borderRadius: 30, backgroundColor: c.cyanSoft, borderWidth: 1, borderColor: 'rgba(0,212,255,0.28)', alignItems: 'center', justifyContent: 'center', marginBottom: 30 }, heroLogo: { width: 92, height: 92 },
  greeting: { color: c.text, fontSize: 44, fontWeight: '800', alignSelf: 'stretch' }, namaste: { color: c.cyan, fontSize: 42, fontWeight: '800', alignSelf: 'stretch' }, title: { color: c.text, fontSize: 32, lineHeight: 38, fontWeight: '800', letterSpacing: -0.9, alignSelf: 'stretch', marginBottom: 10, marginTop: 13 }, description: { color: c.secondary, fontSize: 15, lineHeight: 23, alignSelf: 'stretch', marginBottom: 25 }, personal: { color: c.cyan, fontSize: 14, alignSelf: 'stretch' }, primary: { alignSelf: 'stretch', marginTop: 24 }, tagline: { color: c.muted, fontSize: 12, fontStyle: 'italic', marginTop: 28 }, eyebrow: { color: c.cyan, fontSize: 11, fontWeight: '800', letterSpacing: 1.6, marginBottom: 13, alignSelf: 'stretch' },
  story: { marginBottom: 12 }, quote: { color: c.text, fontSize: 14, lineHeight: 22, marginTop: 12 }, author: { color: c.cyan, fontSize: 12, fontWeight: '700', marginTop: 15 }, stepIcon: { width: 48, height: 48, borderRadius: 15, backgroundColor: c.cyanSoft, alignItems: 'center', justifyContent: 'center' },
  label: { color: c.text, fontSize: 13, fontWeight: '700', marginBottom: 9 }, input: { backgroundColor: c.surface, borderColor: c.border, borderWidth: 1, borderRadius: 13, minHeight: 53, paddingHorizontal: 16, color: c.text, fontSize: 16, marginBottom: 18 },
  plan: { marginBottom: 12 }, bundle: { backgroundColor: '#10242D', borderColor: 'rgba(0,212,255,0.42)' }, planHeading: { flexDirection: 'row', alignItems: 'center', gap: 9 }, planName: { color: c.text, fontSize: 18, fontWeight: '800', flex: 1 }, price: { color: c.text, fontSize: 25, fontWeight: '800' }, planDescription: { color: c.secondary, fontSize: 13, lineHeight: 20, marginTop: 12, marginBottom: 14 }, planPoint: { flexDirection: 'row', gap: 9, alignItems: 'center', marginTop: 8 }, planPointText: { color: c.secondary, fontSize: 12, flex: 1 }, secure: { flexDirection: 'row', alignItems: 'center', gap: 7, marginTop: 8 }, secureText: { color: c.muted, fontSize: 12, flex: 1 }, readyRow: { alignSelf: 'stretch', flexDirection: 'row', gap: 10, alignItems: 'center', marginTop: 12 }, readyText: { color: c.secondary, fontSize: 13 },
  switchAccount: { alignItems: 'center', minHeight: 45, justifyContent: 'center', marginTop: 20 }, switchText: { color: c.muted, fontSize: 12 },
});
