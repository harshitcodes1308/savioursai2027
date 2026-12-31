import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { ChevronRight, LockKeyhole, RotateCcw, Scale, ShieldCheck } from 'lucide-react-native';
import { colors as c } from './theme';
import { Card, Eyebrow, Screen, Title } from './ui';

const policies = [
  { label: 'Privacy Policy', detail: 'How we use and protect your data', icon: ShieldCheck, path: 'privacy-policy' },
  { label: 'Terms and Conditions', detail: 'Using Saviours AI', icon: Scale, path: 'terms-and-conditions' },
  { label: 'Refund Policy', detail: 'Payment and refund information', icon: RotateCcw, path: 'refund-policy' },
] as const;

export default function PoliciesScreen() {
  return <Screen>
    <Eyebrow>ACCOUNT</Eyebrow><Title subtitle="The details behind your Saviours account.">Policies</Title>
    <Card>{policies.map((policy, index) => { const Icon = policy.icon; return <Pressable key={policy.path} accessibilityRole="link" onPress={() => void Linking.openURL(`https://www.saviours.pro/policies/${policy.path}`)} style={[s.row, index > 0 && s.divider]}>
      <View style={s.icon}><Icon color={c.cyan} size={19} /></View>
      <View style={{ flex: 1 }}><Text style={s.label}>{policy.label}</Text><Text style={s.detail}>{policy.detail}</Text></View>
      <ChevronRight color={c.muted} size={17} />
    </Pressable>; })}</Card>
    <View style={s.note}><LockKeyhole color={c.muted} size={16} /><Text style={s.noteText}>Policies open in your browser.</Text></View>
  </Screen>;
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 15 }, divider: { borderTopWidth: 1, borderTopColor: c.border },
  icon: { width: 39, height: 39, borderRadius: 10, backgroundColor: c.cyanSoft, alignItems: 'center', justifyContent: 'center' },
  label: { color: c.text, fontSize: 14, fontWeight: '800' }, detail: { color: c.secondary, fontSize: 11, marginTop: 4 },
  note: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 22 }, noteText: { color: c.muted, fontSize: 12 },
});
