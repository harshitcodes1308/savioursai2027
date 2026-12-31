import { useCallback, useEffect, useState } from 'react';
import { Alert, Linking, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { BookOpen, ExternalLink, LogOut, Trash2, UserRound } from 'lucide-react-native';
import { api, authenticated, errorMessage } from './api';
import { getAccessToken, logout, refreshSession } from './auth';
import { API_BASE_URL, colors as c } from './theme';
import { Body, Button, Card, Divider, ErrorText, Eyebrow, FeatureRow, Loading, Screen, Title } from './ui';

type Profile = { name: string; email: string; phone?: string | null; planType: string; isPaid: boolean; ebooksOwned: string[]; ebooksUnlocked: boolean; createdAt: string };

export default function ProfileScreen({ onLogout, onBuy }: { onLogout: () => void; onBuy: () => void }) {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [name, setName] = useState('');
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');
  const [deleting, setDeleting] = useState(false);
  const load = useCallback(async () => {
    setBusy(true); setError('');
    try { const next = await authenticated(() => api.dashboard.getProfile.query()) as Profile; setProfile(next); setName(next.name); }
    catch (reason) { setError(errorMessage(reason)); }
    finally { setBusy(false); }
  }, []);
  useEffect(() => { void load(); }, [load]);
  async function save() {
    if (name.trim().length < 2) return setError('Please enter your name.');
    setBusy(true); setError('');
    try { await authenticated(() => api.profile.updateProfile.mutate({ name: name.trim() })); setEditing(false); await load(); }
    catch (reason) { setError(errorMessage(reason)); }
    finally { setBusy(false); }
  }
  async function signOut() { await logout(); onLogout(); }
  async function deleteAccount() {
    if (!profile) return;
    setDeleting(true); setError('');
    try {
      async function send(token: string | null) {
        return fetch(`${API_BASE_URL}/api/mobile/account/delete`, {
          method: 'POST',
          headers: { 'content-type': 'application/json', Authorization: `Bearer ${token || ''}` },
          body: JSON.stringify({ confirmEmail: profile!.email }),
        });
      }
      let response = await send(getAccessToken());
      if (response.status === 401 && await refreshSession()) response = await send(getAccessToken());
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.error || 'Could not delete your account.');
      }
      await logout();
      onLogout();
    } catch (reason) { setError(errorMessage(reason)); }
    finally { setDeleting(false); }
  }
  function confirmDelete() {
    Alert.alert('Delete your account permanently?', 'Your profile, study plans, practice history, and app access will be removed. This cannot be undone.', [
      { text: 'Keep account', style: 'cancel' },
      { text: 'Delete account', style: 'destructive', onPress: () => void deleteAccount() },
    ]);
  }
  return <Screen refresh={() => void load()} refreshing={busy}>
    <Eyebrow>ACCOUNT</Eyebrow><Title subtitle="Your Saviours space, all together.">Profile.</Title><ErrorText message={error} />
    {busy && !profile ? <Loading /> : profile && <>
      <Card><View style={s.identity}><View style={s.avatar}><UserRound color={c.cyan} size={25} /></View><View style={{ flex: 1 }}><Text style={s.name}>{profile.name}</Text><Text style={s.email}>{profile.email}</Text></View></View><Divider />
        {editing ? <><TextInput value={name} onChangeText={setName} style={s.input} placeholder="Your name" placeholderTextColor={c.muted} /><View style={{ flexDirection: 'row', gap: 8 }}><Button label="Cancel" variant="secondary" onPress={() => { setEditing(false); setName(profile.name); }} style={{ flex: 1 }} /><Button label="Save" onPress={() => void save()} loading={busy} style={{ flex: 1 }} /></View></> : <Button label="Edit name" variant="secondary" onPress={() => setEditing(true)} />}
      </Card>
      <Text style={s.heading}>Membership</Text><Card style={s.membership}><Text style={s.memberLabel}>CURRENT PLAN</Text><Text style={s.memberTitle}>{profile.planType === 'BUNDLE' ? 'Sidekick Bundle' : profile.planType === 'PRO' ? 'Saviours AI Pro' : 'Free plan'}</Text><Text style={s.memberDetail}>{profile.ebooksUnlocked ? 'Complete Sidekick library unlocked' : profile.ebooksOwned.length ? `${profile.ebooksOwned.length} Sidekick books owned` : 'Start with free access and feature previews'}</Text></Card>
      {!profile.isPaid && <Button label="Explore Pro and Bundle" onPress={onBuy} style={{ marginTop: 15 }} />}
      <Text style={s.heading}>Account details</Text><Card><FeatureRow icon={BookOpen} title="E-books owned" detail="Available in your Library" right={String(profile.ebooksUnlocked ? 'All' : profile.ebooksOwned.length)} /><View style={s.detailRow}><Text style={s.detailLabel}>Email</Text><Text style={s.detailValue}>{profile.email}</Text></View>{profile.phone && <View style={s.detailRow}><Text style={s.detailLabel}>Phone</Text><Text style={s.detailValue}>{profile.phone}</Text></View>}</Card>
      <Text style={s.heading}>Help</Text><Card><FeatureRow icon={ExternalLink} title="Contact Saviours" detail="care.savioursai@gmail.com" onPress={() => void Linking.openURL('mailto:care.savioursai@gmail.com')} /><FeatureRow icon={ExternalLink} title="Privacy policy" detail="Read how data is handled" onPress={() => void Linking.openURL('https://saviours.pro/policies/privacy-policy')} /></Card>
      <Button label="Sign out" icon={LogOut} variant="secondary" onPress={() => void signOut()} style={{ marginTop: 25 }} />
      <View style={s.danger}><Text style={s.dangerTitle}>Delete account</Text><Text style={s.dangerBody}>Permanently remove your account and study data. You can also request deletion at saviours.pro/delete-account.</Text><Pressable accessibilityRole="button" accessibilityState={{ disabled: deleting }} disabled={deleting} onPress={confirmDelete} style={s.deleteButton}><Trash2 color={c.error} size={17} /><Text style={s.deleteText}>{deleting ? 'Deleting account…' : 'Delete my account'}</Text></Pressable></View>
    </>}
  </Screen>;
}
const s = StyleSheet.create({
  identity: { flexDirection: 'row', gap: 13, alignItems: 'center' }, avatar: { width: 48, height: 48, borderRadius: 15, backgroundColor: c.cyanSoft, alignItems: 'center', justifyContent: 'center' },
  name: { color: c.text, fontSize: 18, fontWeight: '800' }, email: { color: c.secondary, fontSize: 12, marginTop: 3 },
  input: { minHeight: 50, backgroundColor: c.background, borderWidth: 1, borderColor: c.border, borderRadius: 11, paddingHorizontal: 13, color: c.text, fontSize: 16, marginBottom: 10 },
  heading: { color: c.text, fontSize: 18, fontWeight: '800', marginTop: 28, marginBottom: 12 },
  membership: { backgroundColor: '#10242D', borderColor: 'rgba(0,212,255,0.3)' }, memberLabel: { color: c.cyan, fontSize: 11, fontWeight: '800', letterSpacing: 2 },
  memberTitle: { color: c.text, fontSize: 25, fontWeight: '800', marginTop: 12 }, memberDetail: { color: c.secondary, fontSize: 13, marginTop: 8 },
  detailRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 10, paddingTop: 17 }, detailLabel: { color: c.secondary, fontSize: 13 }, detailValue: { color: c.text, fontSize: 13, flexShrink: 1, textAlign: 'right' },
  danger: { marginTop: 32, borderTopWidth: 1, borderTopColor: c.border, paddingTop: 25, paddingBottom: 22 }, dangerTitle: { color: c.text, fontSize: 16, fontWeight: '800' }, dangerBody: { color: c.secondary, fontSize: 12, lineHeight: 19, marginTop: 7, marginBottom: 15 },
  deleteButton: { minHeight: 48, borderColor: c.error, borderWidth: 1, borderRadius: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }, deleteText: { color: c.error, fontSize: 13, fontWeight: '800' },
});
