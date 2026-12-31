import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { ArrowRight, UserRound } from 'lucide-react-native';
import { api, authenticated } from './api';
import { getAccessToken, logout, refreshSession, type MobileUser } from './auth';
import { API_BASE_URL, colors as c } from './theme';
import { Body, Button, Card, ErrorText, Eyebrow, Title } from './ui';

export default function OnboardingScreen({ user, onComplete, onLogout }: { user: MobileUser; onComplete: (user: MobileUser) => void; onLogout: () => void }) {
  const [name, setName] = useState(user.name || '');
  const [phone, setPhone] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    void authenticated(() => api.dashboard.getProfile.query())
      .then(profile => {
        const savedPhone = (profile as { phone?: string | null }).phone;
        if (savedPhone) setPhone(savedPhone);
      })
      .catch(() => { /* The form still works if profile prefill is unavailable. */ });
  }, []);

  async function submit() {
    const cleanedName = name.trim();
    const cleanedPhone = phone.replace(/\D/g, '');
    if (cleanedName.length < 2) return setError('Enter your name to continue.');
    if (cleanedPhone.length !== 10) return setError('Enter a valid 10-digit phone number.');
    setBusy(true); setError('');
    try {
      async function send(token: string | null) {
        return fetch(`${API_BASE_URL}/api/mobile/auth/onboarding`, {
          method: 'POST', headers: { 'content-type': 'application/json', Authorization: `Bearer ${token || ''}` },
          body: JSON.stringify({ name: cleanedName, phone: cleanedPhone }),
        });
      }
      let response = await send(getAccessToken());
      if (response.status === 401 && await refreshSession()) response = await send(getAccessToken());
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || 'Could not save your profile. Try again.');
      const synced = await refreshSession();
      if (!synced) { onLogout(); return; }
      onComplete(synced);
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Could not finish setup.'); }
    finally { setBusy(false); }
  }

  return <KeyboardAvoidingView style={s.root} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
    <ScrollView contentContainerStyle={s.scroll} keyboardShouldPersistTaps="handled">
      <Eyebrow>ONE LAST STEP</Eyebrow>
      <Title subtitle="Set up your study profile so your progress stays with your account.">Make it yours.</Title>
      <Card style={s.card}><View style={s.icon}><UserRound color={c.cyan} size={24} /></View><Text style={s.cardTitle}>Your study space is ready</Text><Body>Use the same account on Android and the web. Your plan and practice results will stay together.</Body></Card>
      <Text style={s.label}>Your name</Text><TextInput value={name} onChangeText={setName} autoComplete="name" placeholder="Your name" placeholderTextColor={c.muted} style={s.input} returnKeyType="next" />
      <Text style={s.label}>Phone number</Text><TextInput value={phone} onChangeText={setPhone} autoComplete="tel" keyboardType="phone-pad" maxLength={14} placeholder="10-digit mobile number" placeholderTextColor={c.muted} style={s.input} returnKeyType="done" onSubmitEditing={() => void submit()} />
      <ErrorText message={error} />
      <Button label="Enter Saviours AI" icon={ArrowRight} onPress={() => void submit()} loading={busy} style={{ marginTop: 15 }} />
      <Button label="Use another account" variant="quiet" onPress={() => void logout().then(onLogout)} disabled={busy} style={{ marginTop: 9 }} />
      <Text style={s.note}>You can change your name later from Profile.</Text>
    </ScrollView>
  </KeyboardAvoidingView>;
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: c.background }, scroll: { flexGrow: 1, paddingHorizontal: 24, paddingTop: 48, paddingBottom: 35 },
  card: { marginBottom: 35 }, icon: { width: 44, height: 44, borderRadius: 14, backgroundColor: c.cyanSoft, alignItems: 'center', justifyContent: 'center', marginBottom: 15 },
  cardTitle: { color: c.text, fontSize: 18, fontWeight: '800', marginBottom: 7 },
  label: { color: c.text, fontSize: 13, fontWeight: '700', marginBottom: 9 },
  input: { backgroundColor: c.surface, borderColor: c.border, borderWidth: 1, borderRadius: 13, minHeight: 53, paddingHorizontal: 16, color: c.text, fontSize: 16, marginBottom: 20 },
  note: { color: c.muted, fontSize: 12, textAlign: 'center', marginTop: 18 },
});
