import type { ReactNode } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { LucideIcon } from 'lucide-react-native';
import { colors as c } from './theme';

export function Screen({ children, refresh, refreshing = false }: { children: ReactNode; refresh?: () => void; refreshing?: boolean }) {
  return <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.screen} keyboardShouldPersistTaps="handled" refreshControl={refresh ? <RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={c.cyan} colors={[c.cyan]} /> : undefined}>{children}</ScrollView>;
}
export function Eyebrow({ children }: { children: ReactNode }) { return <Text style={styles.eyebrow}>{children}</Text>; }
export function Title({ children, subtitle }: { children: ReactNode; subtitle?: string }) { return <View style={{ marginBottom: 24 }}><Text style={styles.title}>{children}</Text>{subtitle && <Text style={styles.subtitle}>{subtitle}</Text>}</View>; }
export function Card({ children, style }: { children: ReactNode; style?: object }) { return <View style={[styles.card, style]}>{children}</View>; }
export function Divider() { return <View style={styles.divider} />; }
export function Body({ children, muted = false }: { children: ReactNode; muted?: boolean }) { return <Text style={[styles.body, muted && { color: c.muted }]}>{children}</Text>; }
export function ErrorText({ message }: { message?: string | null }) { return message ? <Text accessibilityRole="alert" style={styles.error}>{message}</Text> : null; }
export function Loading({ label = 'Loading…' }: { label?: string }) { return <View style={styles.loading}><ActivityIndicator color={c.cyan} /><Text style={styles.loadingText}>{label}</Text></View>; }
export function Button({ label, onPress, icon: Icon, variant = 'primary', disabled = false, loading = false, style }: { label: string; onPress: () => void; icon?: LucideIcon; variant?: 'primary' | 'secondary' | 'quiet'; disabled?: boolean; loading?: boolean; style?: object }) {
  return <Pressable accessibilityRole="button" accessibilityState={{ disabled: disabled || loading }} disabled={disabled || loading} onPress={onPress} style={({ pressed }) => [styles.button, variant === 'secondary' && styles.secondary, variant === 'quiet' && styles.quiet, (disabled || loading) && { opacity: 0.45 }, pressed && { opacity: 0.78 }, style]}>
    {loading ? <ActivityIndicator size="small" color={variant === 'primary' ? c.background : c.cyan} /> : <>{Icon && <Icon color={variant === 'primary' ? c.background : c.cyan} size={18} strokeWidth={2} />}<Text style={[styles.buttonText, variant !== 'primary' && { color: c.text }]}>{label}</Text></>}
  </Pressable>;
}
export function FeatureRow({ icon: Icon, title, detail, onPress, right }: { icon: LucideIcon; title: string; detail: string; onPress?: () => void; right?: string }) {
  return <Pressable accessibilityRole={onPress ? 'button' : 'text'} onPress={onPress} disabled={!onPress} style={({ pressed }) => [styles.feature, pressed && { backgroundColor: c.elevated }]}>
    <View style={styles.featureIcon}><Icon color={c.cyan} size={21} strokeWidth={1.8} /></View>
    <View style={{ flex: 1 }}><Text style={styles.featureTitle}>{title}</Text><Text style={styles.featureDetail}>{detail}</Text></View>
    {right && <Text style={styles.featureRight}>{right}</Text>}
  </Pressable>;
}

const styles = StyleSheet.create({
  screen: { paddingHorizontal: 22, paddingTop: 28, paddingBottom: 38 },
  eyebrow: { color: c.cyan, fontSize: 11, fontWeight: '800', letterSpacing: 2, marginBottom: 11 },
  title: { color: c.text, fontSize: 32, fontWeight: '800', letterSpacing: -1.1, lineHeight: 37 },
  subtitle: { color: c.secondary, fontSize: 14, lineHeight: 21, marginTop: 8 },
  card: { backgroundColor: c.surface, borderColor: c.border, borderWidth: 1, borderRadius: 20, padding: 19 },
  divider: { height: 1, backgroundColor: c.border, marginVertical: 16 },
  body: { color: c.secondary, fontSize: 14, lineHeight: 22 },
  error: { color: c.error, fontSize: 13, lineHeight: 18, marginVertical: 10 },
  loading: { alignItems: 'center', justifyContent: 'center', gap: 12, padding: 36 },
  loadingText: { color: c.secondary, fontSize: 13 },
  button: { minHeight: 52, borderRadius: 13, paddingHorizontal: 18, backgroundColor: c.cyan, flexDirection: 'row', gap: 9, alignItems: 'center', justifyContent: 'center' },
  secondary: { backgroundColor: c.cyanSoft, borderColor: 'rgba(0,212,255,0.34)', borderWidth: 1 },
  quiet: { backgroundColor: 'transparent' },
  buttonText: { color: c.background, fontSize: 15, fontWeight: '800' },
  feature: { minHeight: 70, flexDirection: 'row', alignItems: 'center', gap: 13, paddingVertical: 11, borderBottomColor: c.border, borderBottomWidth: 1 },
  featureIcon: { width: 39, height: 39, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: c.cyanSoft },
  featureTitle: { color: c.text, fontSize: 15, fontWeight: '700' },
  featureDetail: { color: c.secondary, fontSize: 12, marginTop: 3 },
  featureRight: { color: c.cyan, fontSize: 12, fontWeight: '700' },
});
