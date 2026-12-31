import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import {
  BookOpen, BookOpenText, BrainCircuit, CalendarDays, Calculator, ChevronRight,
  CircleHelp, ClipboardCheck, Clock3, FileQuestion, FileText, House,
  LibraryBig, ListChecks, LockKeyhole, Play, ScrollText, UserRound, X,
} from 'lucide-react-native';
import type { LucideIcon } from 'lucide-react-native';
import { colors as c } from './theme';

export type Feature =
  | 'dashboard' | 'preboardReady' | 'preboard60' | 'smartPlanner' | 'monthlyMission'
  | 'studyFlow' | 'videoLectures' | 'sidekickEbooks' | 'chronoScroll'
  | 'numericalMastery' | 'focusMode' | 'competencyTest' | 'customiseTest'
  | 'guessPapers' | 'flipTheQuestion' | 'profile' | 'policies';

type Item = { id: Feature; label: string; icon: LucideIcon; paid?: boolean };
type Group = { label: string; items: Item[] };

const dashboard: Item = { id: 'dashboard', label: 'Dashboard', icon: House };
const planning: Item[] = [
  { id: 'preboardReady', label: 'Pre-Board Ready?', icon: CircleHelp },
  { id: 'preboard60', label: 'Pre-Board 60', icon: Clock3 },
  { id: 'smartPlanner', label: 'Smart Planner', icon: CalendarDays },
  { id: 'monthlyMission', label: 'Monthly Mission', icon: ListChecks },
];
const learning: Item[] = [
  { id: 'studyFlow', label: 'Study Flow', icon: BookOpenText },
  { id: 'videoLectures', label: 'Video Lectures', icon: Play },
  { id: 'sidekickEbooks', label: 'Sidekick Ebooks', icon: LibraryBig, paid: true },
  { id: 'chronoScroll', label: 'ChronoScroll', icon: ScrollText, paid: true },
  { id: 'numericalMastery', label: 'Numerical Mastery', icon: Calculator, paid: true },
  { id: 'focusMode', label: 'Focus Mode', icon: BrainCircuit, paid: true },
];
const practice: Item[] = [
  { id: 'competencyTest', label: 'Competency Test', icon: ClipboardCheck, paid: true },
  { id: 'customiseTest', label: 'Customise Test', icon: FileQuestion, paid: true },
  { id: 'guessPapers', label: 'Guess Papers', icon: FileText, paid: true },
  { id: 'flipTheQuestion', label: 'Flip the Question', icon: BookOpen, paid: true },
];

export const featureLabels: Record<Feature, string> = Object.fromEntries(
  [dashboard, ...planning, ...learning, ...practice, { id: 'profile', label: 'Profile' }, { id: 'policies', label: 'Policies' }]
    .map(item => [item.id, item.label]),
) as Record<Feature, string>;

export function featureGroups(paid: boolean): Group[] {
  return paid ? [
    { label: 'HOME', items: [dashboard] },
    { label: 'PLAN', items: planning },
    { label: 'STUDY', items: learning },
    { label: 'PRACTICE', items: practice },
    { label: 'ACCOUNT', items: [{ id: 'profile', label: 'Profile', icon: UserRound }, { id: 'policies', label: 'Policies', icon: FileText }] },
  ] : [
    { label: 'HOME', items: [dashboard] },
    { label: 'FREE', items: [...planning, ...learning.slice(0, 2)] },
    { label: 'STUDY', items: learning.slice(2) },
    { label: 'PRACTICE', items: practice },
    { label: 'ACCOUNT', items: [{ id: 'profile', label: 'Profile', icon: UserRound }, { id: 'policies', label: 'Policies', icon: FileText }] },
  ];
}

export default function FeatureDrawer({ selected, paid, userName, userEmail, onSelect, onClose, onUpgrade }: {
  selected: Feature;
  paid: boolean;
  userName: string;
  userEmail: string;
  onSelect: (feature: Feature) => void;
  onClose: () => void;
  onUpgrade: () => void;
}) {
  return <View style={s.layer}>
    <Pressable accessibilityRole="button" accessibilityLabel="Close menu" onPress={onClose} style={s.scrim} />
    <View style={s.panel}>
      <View style={s.brandRow}>
        <Image source={require('../assets/android-icon-foreground.png')} style={s.logo} />
        <View style={{ flex: 1 }}><Text style={s.brand}>SAVIOURS AI</Text><Text style={s.edition}>Class X · 2027 Edition</Text></View>
        <Pressable accessibilityRole="button" accessibilityLabel="Close menu" onPress={onClose} style={s.close}><X color={c.secondary} size={20} /></Pressable>
      </View>
      <View style={s.userCard}><View style={s.avatar}><Text style={s.initial}>{userName.slice(0, 1).toUpperCase() || 'S'}</Text></View><View style={{ flex: 1 }}><Text style={s.name} numberOfLines={1}>{userName || 'Student'}</Text><Text style={s.email} numberOfLines={1}>{userEmail}</Text></View></View>
      <ScrollView style={s.scroller} contentContainerStyle={s.navContent} showsVerticalScrollIndicator={false}>
        {featureGroups(paid).map(group => <View key={group.label} style={s.group}>
          <Text style={s.groupLabel}>{group.label}</Text>
          {group.items.map(item => { const Icon = item.icon; const active = selected === item.id; return <Pressable key={item.id} accessibilityRole="button" accessibilityState={{ selected: active }} onPress={() => onSelect(item.id)} style={[s.item, active && s.active]}>
            <Icon color={active ? c.cyan : c.secondary} size={18} strokeWidth={active ? 2.2 : 1.8} />
            <Text style={[s.itemText, active && s.itemTextActive]}>{item.label}</Text>
            {!paid && item.paid && <LockKeyhole color={c.muted} size={13} />}
            {active && <ChevronRight color={c.cyan} size={16} />}
          </Pressable>; })}
        </View>)}
      </ScrollView>
      {!paid && <Pressable accessibilityRole="button" onPress={onUpgrade} style={s.upgrade}><View style={{ flex: 1 }}><Text style={s.upgradeTitle}>Explore Pro</Text><Text style={s.upgradeText}>Unlock your study tools</Text></View><ChevronRight color={c.cyan} size={18} /></Pressable>}
    </View>
  </View>;
}

const s = StyleSheet.create({
  layer: { ...StyleSheet.absoluteFill, zIndex: 20, flexDirection: 'row' },
  scrim: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(0,0,0,0.68)' },
  panel: { width: 292, maxWidth: '84%', height: '100%', backgroundColor: '#0D101A', borderRightWidth: 1, borderRightColor: c.border },
  brandRow: { minHeight: 72, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', borderBottomWidth: 1, borderBottomColor: c.border, gap: 9 },
  logo: { width: 35, height: 35 }, brand: { color: c.text, fontSize: 14, fontWeight: '800', letterSpacing: 1.5 }, edition: { color: c.muted, fontSize: 10, marginTop: 3 },
  close: { width: 35, height: 35, alignItems: 'center', justifyContent: 'center' },
  userCard: { marginHorizontal: 12, marginTop: 14, padding: 10, minHeight: 58, flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 11, backgroundColor: c.surface, borderWidth: 1, borderColor: c.border },
  avatar: { width: 35, height: 35, borderRadius: 9, backgroundColor: c.cyanSoft, alignItems: 'center', justifyContent: 'center' }, initial: { color: c.cyan, fontSize: 14, fontWeight: '800' },
  name: { color: c.text, fontSize: 13, fontWeight: '700' }, email: { color: c.muted, fontSize: 10, marginTop: 3 },
  scroller: { flex: 1, marginTop: 8 }, navContent: { paddingHorizontal: 11, paddingBottom: 18 }, group: { marginBottom: 10 },
  groupLabel: { color: c.muted, opacity: 0.8, fontSize: 10, fontWeight: '800', letterSpacing: 1.6, paddingHorizontal: 11, paddingTop: 10, paddingBottom: 5 },
  item: { minHeight: 43, borderRadius: 9, paddingHorizontal: 11, flexDirection: 'row', alignItems: 'center', gap: 10 },
  active: { backgroundColor: c.cyanSoft, borderLeftWidth: 2, borderLeftColor: c.cyan },
  itemText: { flex: 1, color: c.secondary, fontSize: 13, fontWeight: '600' }, itemTextActive: { color: c.cyan, fontWeight: '800' },
  upgrade: { minHeight: 64, borderTopWidth: 1, borderTopColor: c.border, flexDirection: 'row', alignItems: 'center', marginHorizontal: 11, paddingHorizontal: 10 },
  upgradeTitle: { color: c.cyan, fontSize: 13, fontWeight: '800' }, upgradeText: { color: c.muted, fontSize: 11, marginTop: 3 },
});
