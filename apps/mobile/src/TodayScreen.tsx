import { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { BookOpenText, BrainCircuit, CalendarDays, Calculator, Check, Circle, CircleHelp, ClipboardCheck, Clock3, FileQuestion, FileText, Flame, LibraryBig, ListChecks, Play, ScrollText, Target, Timer } from 'lucide-react-native';
import type { LucideIcon } from 'lucide-react-native';
import type { Feature } from './FeatureDrawer';
import { api, authenticated, errorMessage } from './api';
import { colors as c } from './theme';
import { Body, Card, ErrorText, Eyebrow, FeatureRow, Loading, Screen, Title } from './ui';

type Plan = { id: string; topicName: string | null; completed: boolean; estimatedHours: number; subject?: { name: string } | null; chapter?: { name: string } | null };
type Stats = { todayHours: number; weeklyProgress: number; currentStreak: number };

const featureGroups: { title: string; items: { id: Feature; name: string; detail: string; icon: LucideIcon }[] }[] = [
  { title: 'PLAN', items: [
    { id: 'preboardReady', name: 'Pre-Board Ready?', detail: 'A quick check of your preparation', icon: CircleHelp },
    { id: 'preboard60', name: 'Pre-Board 60', detail: 'A guided 60-day study path', icon: Clock3 },
    { id: 'smartPlanner', name: 'Smart Planner', detail: 'Turn chapters into a daily plan', icon: CalendarDays },
    { id: 'monthlyMission', name: 'Monthly Mission', detail: 'Track your goals month by month', icon: ListChecks },
  ] },
  { title: 'STUDY', items: [
    { id: 'studyFlow', name: 'Study Flow', detail: 'Watch, revise and practise by chapter', icon: BookOpenText },
    { id: 'videoLectures', name: 'Video Lectures', detail: 'Lessons and revision marathons', icon: Play },
    { id: 'sidekickEbooks', name: 'Sidekick Ebooks', detail: 'Preview or read your study companions', icon: LibraryBig },
    { id: 'chronoScroll', name: 'ChronoScroll', detail: 'Learn History dates through quick recall', icon: ScrollText },
    { id: 'numericalMastery', name: 'Numerical Mastery', detail: 'Formulas, examples and PYQs', icon: Calculator },
    { id: 'focusMode', name: 'Focus Mode', detail: 'Pomodoro and deep focus sessions', icon: BrainCircuit },
  ] },
  { title: 'PRACTICE', items: [
    { id: 'competencyTest', name: 'Competency Test', detail: 'Chapter-wise questions and scores', icon: ClipboardCheck },
    { id: 'customiseTest', name: 'Customise Test', detail: 'Build a timed test from question banks', icon: FileQuestion },
    { id: 'guessPapers', name: 'Guess Papers', detail: 'Timed papers with answer keys', icon: FileText },
    { id: 'flipTheQuestion', name: 'Flip the Question', detail: 'Solve Java challenges from output', icon: BookOpenText },
  ] },
];

export default function TodayScreen({ onNavigate }: { onNavigate: (feature: Feature) => void }) {
  const [name, setName] = useState('student');
  const [stats, setStats] = useState<Stats | null>(null);
  const [plans, setPlans] = useState<Plan[]>([]);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    setBusy(true); setError('');
    try {
      const [profile, summary, tasks] = await Promise.all([
        authenticated(() => api.dashboard.getProfile.query()),
        authenticated(() => api.dashboard.getStudyStats.query()),
        authenticated(() => api.planner.getTodayPlans.query()),
      ]);
      setName(String((profile as { name: string }).name || 'student').split(' ')[0]);
      setStats(summary as Stats); setPlans(tasks as Plan[]);
    } catch (reason) { setError(errorMessage(reason)); }
    finally { setBusy(false); }
  }, []);
  useEffect(() => { void load(); }, [load]);
  async function toggle(plan: Plan) {
    try {
      await authenticated(() => api.planner.togglePlanComplete.mutate({ planId: plan.id, completed: !plan.completed }));
      setPlans(current => current.map(item => item.id === plan.id ? { ...item, completed: !item.completed } : item));
    } catch (reason) { setError(errorMessage(reason)); }
  }
  const done = plans.filter(p => p.completed).length;
  return <Screen refresh={() => void load()} refreshing={busy}>
    <Eyebrow>YOUR STUDY DAY</Eyebrow><Title subtitle="Your next step, your pace.">Hello, {name}.</Title>
    <ErrorText message={error} />
    {busy && !stats ? <Loading /> : <>
      <Card style={s.hero}><Text style={s.kicker}>TODAY’S PLAN</Text><Text style={s.big}>{done}<Text style={s.of}> / {plans.length}</Text></Text><Text style={s.sub}>tasks completed</Text><View style={s.track}><View style={[s.fill, { width: `${plans.length ? done / plans.length * 100 : 0}%` }]} /></View></Card>
      <View style={s.stats}>
        <Card style={s.stat}><Flame color={c.cyan} size={20} /><Text style={s.statValue}>{stats?.currentStreak ?? 0}</Text><Text style={s.statLabel}>day streak</Text></Card>
        <Card style={s.stat}><Target color={c.cyan} size={20} /><Text style={s.statValue}>{stats?.weeklyProgress ?? 0}%</Text><Text style={s.statLabel}>weekly plan</Text></Card>
        <Card style={s.stat}><Timer color={c.cyan} size={20} /><Text style={s.statValue}>{stats?.todayHours ?? 0}h</Text><Text style={s.statLabel}>studied</Text></Card>
      </View>
      <Text style={s.heading}>Today’s tasks</Text><Card>{plans.length ? plans.map(plan => <Pressable key={plan.id} accessibilityRole="checkbox" accessibilityState={{ checked: plan.completed }} onPress={() => void toggle(plan)} style={s.plan}><View style={[s.check, plan.completed && s.checked]}>{plan.completed ? <Check size={16} color={c.background} /> : <Circle size={17} color={c.muted} />}</View><View style={{ flex: 1 }}><Text style={[s.planTitle, plan.completed && s.complete]}>{plan.topicName || plan.chapter?.name || 'Study task'}</Text><Text style={s.meta}>{plan.subject?.name || 'Subject'} · {plan.estimatedHours}h</Text></View></Pressable>) : <Body>Your study plan will appear here once you create one.</Body>}</Card>
      <Text style={s.heading}>Explore your tools</Text><Body>Each feature has its own space. Choose one to start.</Body>
      {featureGroups.map(group => <View key={group.title}><Text style={s.groupLabel}>{group.title}</Text><Card>{group.items.map(item => <FeatureRow key={item.id} icon={item.icon} title={item.name} detail={item.detail} onPress={() => onNavigate(item.id)} right="Open" />)}</Card></View>)}
    </>}
  </Screen>;
}
const s = StyleSheet.create({
  hero: { backgroundColor: '#10242D', borderColor: 'rgba(0,212,255,0.25)' }, kicker: { color: c.cyan, fontSize: 11, fontWeight: '800', letterSpacing: 2 },
  big: { color: c.text, fontSize: 60, fontWeight: '800', marginTop: 12 }, of: { color: c.secondary, fontSize: 28 }, sub: { color: c.secondary, fontSize: 13 },
  track: { backgroundColor: c.border, height: 6, borderRadius: 5, marginTop: 18, overflow: 'hidden' }, fill: { backgroundColor: c.cyan, height: 6 },
  stats: { flexDirection: 'row', gap: 8, marginTop: 10 }, stat: { flex: 1, padding: 13 }, statValue: { color: c.text, fontSize: 21, fontWeight: '800', marginTop: 10 }, statLabel: { color: c.secondary, fontSize: 11 },
  heading: { color: c.text, fontSize: 18, fontWeight: '800', marginTop: 28, marginBottom: 11 },
  groupLabel: { color: c.cyan, fontSize: 11, fontWeight: '800', letterSpacing: 1.8, marginTop: 25, marginBottom: 10 },
  plan: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 11, borderBottomWidth: 1, borderBottomColor: c.border },
  check: { width: 28, height: 28, borderRadius: 14, borderColor: c.border, borderWidth: 1, alignItems: 'center', justifyContent: 'center' }, checked: { backgroundColor: c.cyan, borderColor: c.cyan },
  planTitle: { color: c.text, fontSize: 14, fontWeight: '700' }, complete: { color: c.muted, textDecorationLine: 'line-through' }, meta: { color: c.secondary, fontSize: 11, marginTop: 3 },
});
