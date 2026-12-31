import { useState } from 'react';
import { Image, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { ArrowRight, Eye, EyeOff } from 'lucide-react-native';
import { googleLogin, login, signup, type MobileUser } from './auth';
import { colors as c } from './theme';
import { Button, ErrorText } from './ui';

export default function AuthScreen({ onSuccess }: { onSuccess: (user: MobileUser) => void }) {
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit() {
    if (!email.trim() || !password) return setError('Enter your email and password.');
    if (mode === 'signup' && name.trim().length < 2) return setError('Enter your name.');
    if (mode === 'signup' && password.length < 6) return setError('Use at least 6 characters for your password.');
    setBusy(true); setError('');
    try {
      const user = mode === 'login' ? await login(email, password) : await signup(name, email, password, phone);
      onSuccess(user);
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Please try again.'); }
    finally { setBusy(false); }
  }

  async function signInWithGoogle() {
    setBusy(true); setError('');
    try { const user = await googleLogin(); if (user) onSuccess(user); }
    catch (reason) { setError(reason instanceof Error ? reason.message : 'Google sign-in failed.'); }
    finally { setBusy(false); }
  }

  return <KeyboardAvoidingView style={{ flex: 1, backgroundColor: c.background }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
    <ScrollView contentContainerStyle={s.scroll} keyboardShouldPersistTaps="handled">
      <View style={s.brand}><Image source={require('../assets/android-icon-foreground.png')} style={s.logo} /><Text style={s.brandText}>SAVIOURS AI</Text></View>
      <Text style={s.kicker}>YOUR ICSE STUDY SPACE</Text>
      <Text style={s.title}>{mode === 'login' ? 'Good to have you back.' : 'Let’s get you started.'}</Text>
      <Text style={s.subtitle}>{mode === 'login' ? 'Pick up exactly where you left off.' : 'Your preparation, made a little clearer every day.'}</Text>
      <View style={s.form}>
        {mode === 'signup' && <><Text style={s.label}>Your name</Text><TextInput value={name} onChangeText={setName} placeholder="Name" placeholderTextColor={c.muted} style={s.input} autoComplete="name" returnKeyType="next" /></>}
        <Text style={s.label}>Email address</Text>
        <TextInput value={email} onChangeText={setEmail} placeholder="you@example.com" placeholderTextColor={c.muted} style={s.input} autoCapitalize="none" autoCorrect={false} keyboardType="email-address" autoComplete="email" returnKeyType="next" />
        {mode === 'signup' && <><Text style={s.label}>Phone number <Text style={s.optional}>(optional)</Text></Text><TextInput value={phone} onChangeText={setPhone} placeholder="10-digit mobile number" placeholderTextColor={c.muted} style={s.input} keyboardType="phone-pad" autoComplete="tel" /></>}
        <Text style={s.label}>Password</Text>
        <View style={s.passwordWrap}><TextInput value={password} onChangeText={setPassword} placeholder="Your password" placeholderTextColor={c.muted} style={[s.input, { flex: 1, marginBottom: 0, borderWidth: 0 }]} secureTextEntry={!showPassword} autoComplete={mode === 'signup' ? 'new-password' : 'current-password'} onSubmitEditing={submit} returnKeyType="go" /><Pressable accessibilityLabel={showPassword ? 'Hide password' : 'Show password'} accessibilityRole="button" onPress={() => setShowPassword(!showPassword)} style={s.eye}>{showPassword ? <EyeOff color={c.secondary} size={19} /> : <Eye color={c.secondary} size={19} />}</Pressable></View>
        <ErrorText message={error} />
        <Button label={mode === 'login' ? 'Sign in' : 'Create account'} icon={ArrowRight} onPress={submit} loading={busy} style={{ marginTop: 20 }} />
        <Button label="Continue with Google" onPress={() => void signInWithGoogle()} disabled={busy} variant="secondary" style={{ marginTop: 10 }} />
      </View>
      <Pressable accessibilityRole="button" onPress={() => { setMode(mode === 'login' ? 'signup' : 'login'); setError(''); }} style={s.switcher}><Text style={s.switchText}>{mode === 'login' ? 'New to Saviours? ' : 'Already have an account? '}<Text style={{ color: c.cyan, fontWeight: '800' }}>{mode === 'login' ? 'Create account' : 'Sign in'}</Text></Text></Pressable>
      <Text style={s.footer}>Made for ICSE Class 10</Text>
    </ScrollView>
  </KeyboardAvoidingView>;
}

const s = StyleSheet.create({
  scroll: { flexGrow: 1, paddingHorizontal: 25, paddingTop: 38, paddingBottom: 25 },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 68 },
  logo: { width: 38, height: 38 }, brandText: { color: c.text, fontSize: 14, fontWeight: '800', letterSpacing: 2 },
  kicker: { color: c.cyan, fontSize: 11, fontWeight: '800', letterSpacing: 2.2 },
  title: { color: c.text, fontSize: 36, fontWeight: '800', lineHeight: 42, letterSpacing: -1.4, marginTop: 15 },
  subtitle: { color: c.secondary, fontSize: 15, lineHeight: 23, marginTop: 10 },
  form: { marginTop: 35 }, label: { color: c.text, fontSize: 13, fontWeight: '700', marginBottom: 9 },
  optional: { color: c.muted, fontWeight: '400' },
  input: { backgroundColor: c.surface, borderColor: c.border, borderWidth: 1, borderRadius: 13, minHeight: 53, paddingHorizontal: 16, color: c.text, fontSize: 16, marginBottom: 19 },
  passwordWrap: { flexDirection: 'row', alignItems: 'center', backgroundColor: c.surface, borderColor: c.border, borderWidth: 1, borderRadius: 13 },
  eye: { width: 49, height: 52, alignItems: 'center', justifyContent: 'center' },
  switcher: { alignItems: 'center', padding: 18, marginTop: 15 }, switchText: { color: c.secondary, fontSize: 14 },
  footer: { color: c.muted, fontSize: 11, textAlign: 'center', marginTop: 'auto', paddingTop: 40 },
});
