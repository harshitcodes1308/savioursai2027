import { useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import RazorpayCheckout from 'react-native-razorpay';
import { ArrowLeft, BookOpen, LibraryBig, ShieldCheck, Sparkles } from 'lucide-react-native';
import { getAccessToken, getCurrentUser, refreshSession } from './auth';
import { API_BASE_URL, colors as c } from './theme';
import { Body, Button, Card, ErrorText, Eyebrow, Screen, Title } from './ui';

export type PurchaseBook = { id: string; name: string };
type Choice = { type: 'PRO' | 'EBOOK_BUNDLE' | 'EBOOK_SINGLE'; name: string; price: number; detail: string; ebookId?: string };
type Order = { success: boolean; keyId: string; order: { id: string; amount: number; currency: string } };

async function post<T>(path: string, body: object): Promise<T> {
  for (let attempt = 0; attempt < 2; attempt++) {
    const token = getAccessToken();
    const response = await fetch(`${API_BASE_URL}${path}`, { method: 'POST', headers: { 'content-type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify(body) });
    if (response.status === 401 && attempt === 0 && await refreshSession()) continue;
    const data = await response.json().catch(() => ({}));
    if (!response.ok && response.status !== 202) throw new Error(data.error || 'Payment could not be completed.');
    return data as T;
  }
  throw new Error('Please sign in again.');
}

export default function PurchaseScreen({ onBack, onSuccess, book, selectedType }: { onBack: () => void; onSuccess: () => void; book?: PurchaseBook | null; selectedType?: 'PRO' | 'EBOOK_BUNDLE' }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const user = getCurrentUser();
  const availableChoices: Choice[] = [
    { type: 'PRO', name: 'Saviours AI Pro', price: 99, detail: 'Full access to study tools and practice.' },
    { type: 'EBOOK_BUNDLE', name: 'Sidekick Bundle', price: 299, detail: 'Every Sidekick e-book, future books, and Pro.' },
    ...(book ? [{ type: 'EBOOK_SINGLE' as const, name: book.name, price: 49, detail: 'Own this Sidekick e-book.', ebookId: book.id }] : []),
  ];
  const choices = selectedType ? availableChoices.filter(choice => choice.type === selectedType) : availableChoices;

  async function buy(choice: Choice) {
    if (busy) return;
    setBusy(true); setError(''); setNotice('');
    try {
      const order = await post<Order>('/api/create-order', { type: choice.type, ...(choice.ebookId ? { ebookId: choice.ebookId } : {}) });
      if (!order.success || !order.keyId || !order.order?.id || Number(order.order.amount) !== choice.price * 100 || order.order.currency !== 'INR') throw new Error('Order amount could not be confirmed.');
      const payment = await RazorpayCheckout.open({ key: order.keyId, amount: Number(order.order.amount), currency: 'INR', name: 'Saviours AI', description: choice.name, order_id: order.order.id, prefill: { email: user?.email, name: user?.name }, theme: { color: c.cyan } });
      if (payment.razorpay_order_id !== order.order.id) throw new Error('Payment order did not match. Contact support if charged.');
      const result = await post<{ success: boolean; pending?: boolean }>('/api/mobile/payments/verify', payment);
      if (result.success) { await refreshSession(); Alert.alert('Purchase complete', `${choice.name} is ready in your account.`, [{ text: 'Continue', onPress: onSuccess }]); }
      else if (result.pending) setNotice('Payment is processing. Your access will appear once it is confirmed. Check Profile shortly.');
      else throw new Error('Payment could not be verified. Contact support if charged.');
    } catch (reason) {
      const message = reason instanceof Error ? reason.message : 'Payment was not completed.';
      if (/cancel|dismiss|closed/i.test(message)) setNotice('Payment cancelled. Your account was not changed.');
      else setError(message);
    } finally { setBusy(false); }
  }

  return <Screen>
    <Pressable accessibilityRole="button" onPress={onBack} style={s.back}><ArrowLeft color={c.cyan} size={20} /><Text style={s.backText}>Back</Text></Pressable>
    <Eyebrow>ONE-TIME ACCESS</Eyebrow><Title subtitle="Your purchase stays linked to your Saviours account.">Make more possible.</Title>
    <ErrorText message={error} />{!!notice && <Text accessibilityRole="alert" style={s.notice}>{notice}</Text>}
    {choices.map(choice => { const bundle = choice.type === 'EBOOK_BUNDLE'; const Icon = bundle ? LibraryBig : choice.type === 'PRO' ? Sparkles : BookOpen; return <Card key={`${choice.type}:${choice.ebookId || ''}`} style={[s.choice, bundle && s.bundle]}>
      <View style={s.top}><View style={s.icon}><Icon color={c.cyan} size={22} /></View><View style={{ flex: 1 }}><Text style={s.name}>{choice.name}</Text><Text style={s.detail}>{choice.detail}</Text></View></View>
      <View style={s.priceRow}><Text style={s.price}>₹{choice.price}</Text><Text style={s.once}>one-time payment</Text></View>
      {bundle && <Text style={s.detail}>All 10 current books  ·  Upcoming books  ·  Saviours AI Pro</Text>}
      <Button label={`Get ${choice.name}`} onPress={() => void buy(choice)} loading={busy} disabled={busy} variant={bundle ? 'primary' : 'secondary'} style={{ marginTop: 17 }} />
    </Card>; })}
    <View style={s.secure}><ShieldCheck color={c.secondary} size={18} /><Body>Secure checkout. Access follows server verification.</Body></View>
    <Text style={s.help}>Payment help: care.savioursai@gmail.com</Text>
  </Screen>;
}
const s = StyleSheet.create({
  back: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 42, marginBottom: 20 }, backText: { color: c.cyan, fontSize: 14, fontWeight: '700' },
  choice: { marginBottom: 13 }, bundle: { backgroundColor: '#10242D', borderColor: 'rgba(0,212,255,0.4)' }, top: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  icon: { width: 43, height: 43, backgroundColor: c.cyanSoft, borderRadius: 13, alignItems: 'center', justifyContent: 'center' }, name: { color: c.text, fontSize: 17, fontWeight: '800' }, detail: { color: c.secondary, fontSize: 12, lineHeight: 18, marginTop: 5 },
  priceRow: { flexDirection: 'row', alignItems: 'baseline', gap: 9, marginTop: 18 }, price: { color: c.text, fontSize: 31, fontWeight: '800' }, once: { color: c.secondary, fontSize: 12 },
  secure: { flexDirection: 'row', gap: 9, alignItems: 'center', marginTop: 10 }, help: { color: c.muted, fontSize: 12, textAlign: 'center', marginTop: 21 }, notice: { color: c.cyan, fontSize: 13, lineHeight: 19, marginBottom: 17 },
});
