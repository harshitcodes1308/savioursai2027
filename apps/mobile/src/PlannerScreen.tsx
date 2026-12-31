import { useCallback, useEffect, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { ArrowLeft, CalendarDays, Check, Minus, Plus, Sparkles, Trash2 } from 'lucide-react-native';
import { api, authenticated, errorMessage } from './api';
import { colors as c } from './theme';
import { Body, Button, Card, ErrorText, Eyebrow, Loading, Screen, Title } from './ui';

type Subject = { id: string; name: string };
type Chapter = { id: string; name: string; order?: number };
type Plan = {
  id: string; topicName: string | null; planDate: Date | string; completed: boolean;
  estimatedHours: number; subject?: { name: string } | null; chapter?: { name: string } | null;
};

function localDate(offsetDays = 0) {
  const date = new Date();
  date.setDate(date.getDate() + offsetDays);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function validDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

function readableDate(value: Date | string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

export default function PlannerScreen({ onBack }: { onBack: () => void }) {
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [chapters, setChapters] = useState<Chapter[]>([]);
  const [plans, setPlans] = useState<Plan[]>([]);
  const [subjectId, setSubjectId] = useState('');
  const [chapterIds, setChapterIds] = useState<string[]>([]);
  const [startDate, setStartDate] = useState(localDate());
  const [targetDate, setTargetDate] = useState(localDate(14));
  const [dailyHours, setDailyHours] = useState(2);
  const [loading, setLoading] = useState(true);
  const [chaptersLoading, setChaptersLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [busyPlanId, setBusyPlanId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [result, setResult] = useState('');

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const [subjectsResult, plansResult] = await Promise.all([
        authenticated(() => api.content.getSubjects.query()),
        authenticated(() => api.planner.getMyPlans.query({})),
      ]);
      setSubjects(subjectsResult as Subject[]);
      setPlans(plansResult as Plan[]);
    } catch (reason) { setError(errorMessage(reason)); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { void load(); }, [load]);

  async function selectSubject(id: string) {
    setSubjectId(id); setChapterIds([]); setChapters([]); setError('');
    setChaptersLoading(true);
    try { setChapters(await authenticated(() => api.content.getChaptersBySubject.query({ subjectId: id })) as Chapter[]); }
    catch (reason) { setError(errorMessage(reason)); }
    finally { setChaptersLoading(false); }
  }

  function toggleChapter(id: string) {
    setChapterIds(current => current.includes(id) ? current.filter(item => item !== id) : [...current, id]);
  }

  async function generate() {
    setError(''); setResult('');
    if (!subjectId || chapterIds.length === 0) { setError('Choose a subject and at least one chapter.'); return; }
    if (!validDate(startDate) || !validDate(targetDate)) { setError('Use YYYY-MM-DD for both dates.'); return; }
    if (startDate < localDate()) { setError('Start date cannot be in the past.'); return; }
    if (targetDate < startDate) { setError('Target date must be on or after the start date.'); return; }
    setSubmitting(true);
    try {
      const generated = await authenticated(() => api.planner.generateSmartPlan.mutate({ subjectId, chapterIds, startDate, targetDate, dailyHours })) as { plansCreated: number; warning?: string | null; recommendation?: string | null };
      setResult(`${generated.plansCreated} study tasks added.${generated.warning ? ` ${generated.warning}` : ''}${generated.recommendation ? ` ${generated.recommendation}` : ''}`);
      setPlans(await authenticated(() => api.planner.getMyPlans.query({})) as Plan[]);
    } catch (reason) { setError(errorMessage(reason)); }
    finally { setSubmitting(false); }
  }

  async function togglePlan(plan: Plan) {
    setBusyPlanId(plan.id); setError('');
    try {
      await authenticated(() => api.planner.togglePlanComplete.mutate({ planId: plan.id, completed: !plan.completed }));
      setPlans(current => current.map(item => item.id === plan.id ? { ...item, completed: !item.completed } : item));
    } catch (reason) { setError(errorMessage(reason)); }
    finally { setBusyPlanId(null); }
  }

  function confirmClear() {
    Alert.alert('Clear your study plan?', 'This removes every saved planner task from your account.', [
      { text: 'Keep plan', style: 'cancel' },
      { text: 'Clear plan', style: 'destructive', onPress: () => void (async () => {
        setError('');
        try { await authenticated(() => api.planner.clearAllPlans.mutate()); setPlans([]); setResult('Study plan cleared.'); }
        catch (reason) { setError(errorMessage(reason)); }
      })() },
    ]);
  }

  const done = plans.filter(plan => plan.completed).length;
  return <Screen refresh={() => void load()} refreshing={loading}>
    <Pressable accessibilityRole="button" accessibilityLabel="Back to Today" onPress={onBack} style={s.back}><ArrowLeft color={c.cyan} size={20} /><Text style={s.backText}>Today</Text></Pressable>
    <Eyebrow>SMART PLANNER</Eyebrow>
    <Title subtitle="Turn your chapters into a practical daily plan.">Make a study plan.</Title>
    <ErrorText message={error} />
    {loading ? <Loading label="Loading your planner…" /> : <>
      <Card style={s.summary}><View style={s.summaryTop}><CalendarDays color={c.cyan} size={21} /><Text style={s.summaryLabel}>YOUR SAVED PLAN</Text></View><Text style={s.summaryValue}>{done}<Text style={s.summaryTotal}> / {plans.length}</Text></Text><Body>tasks completed</Body></Card>

      <Text style={s.heading}>1. Choose a subject</Text>
      <View style={s.chips}>{subjects.map(subject => <Pressable key={subject.id} accessibilityRole="button" accessibilityState={{ selected: subjectId === subject.id }} onPress={() => void selectSubject(subject.id)} style={[s.chip, subjectId === subject.id && s.chipSelected]}><Text style={[s.chipText, subjectId === subject.id && s.chipTextSelected]}>{subject.name}</Text></Pressable>)}</View>

      <Text style={s.heading}>2. Select chapters</Text>
      <Card>{!subjectId ? <Body>Choose a subject to see its chapters.</Body> : chaptersLoading ? <Loading label="Loading chapters…" /> : chapters.length ? <><Pressable accessibilityRole="button" onPress={() => setChapterIds(chapterIds.length === chapters.length ? [] : chapters.map(chapter => chapter.id))} style={s.selectAll}><Text style={s.selectAllText}>{chapterIds.length === chapters.length ? 'Clear selection' : 'Select all chapters'}</Text><Text style={s.count}>{chapterIds.length} selected</Text></Pressable>{chapters.map(chapter => { const selected = chapterIds.includes(chapter.id); return <Pressable key={chapter.id} accessibilityRole="checkbox" accessibilityState={{ checked: selected }} onPress={() => toggleChapter(chapter.id)} style={s.chapter}><View style={[s.checkbox, selected && s.checked]}>{selected && <Check color={c.background} size={15} />}</View><Text style={s.chapterName}>{chapter.name}</Text></Pressable>; })}</> : <Body>No chapters found for this subject.</Body>}</Card>

      <Text style={s.heading}>3. Set your study window</Text>
      <Card><Text style={s.fieldLabel}>START DATE</Text><TextInput accessibilityLabel="Start date, year month day" value={startDate} onChangeText={setStartDate} placeholder="YYYY-MM-DD" placeholderTextColor={c.muted} keyboardType="numbers-and-punctuation" style={s.input} /><Text style={s.fieldLabel}>TARGET DATE</Text><TextInput accessibilityLabel="Target date, year month day" value={targetDate} onChangeText={setTargetDate} placeholder="YYYY-MM-DD" placeholderTextColor={c.muted} keyboardType="numbers-and-punctuation" style={s.input} /><View style={s.datePresets}>{[7, 14, 30].map(days => <Pressable key={days} accessibilityRole="button" onPress={() => { setStartDate(localDate()); setTargetDate(localDate(days)); }} style={s.preset}><Text style={s.presetText}>{days} days</Text></Pressable>)}</View><Text style={[s.fieldLabel, { marginTop: 20 }]}>STUDY HOURS PER DAY</Text><View style={s.stepper}><Pressable accessibilityRole="button" accessibilityLabel="Reduce daily hours" disabled={dailyHours <= 1} onPress={() => setDailyHours(value => Math.max(1, value - 1))} style={s.stepButton}><Minus color={dailyHours <= 1 ? c.muted : c.cyan} size={19} /></Pressable><Text style={s.hours}>{dailyHours}h</Text><Pressable accessibilityRole="button" accessibilityLabel="Increase daily hours" disabled={dailyHours >= 12} onPress={() => setDailyHours(value => Math.min(12, value + 1))} style={s.stepButton}><Plus color={dailyHours >= 12 ? c.muted : c.cyan} size={19} /></Pressable></View></Card>
      <View style={{ marginTop: 18 }}><Button label={submitting ? 'Building your plan…' : 'Build my plan'} icon={Sparkles} onPress={() => void generate()} loading={submitting} disabled={!subjectId || chapterIds.length === 0} /></View>
      {!!result && <Text accessibilityRole="alert" style={s.result}>{result}</Text>}

      <View style={s.savedHeading}><Text style={s.heading}>Saved study tasks</Text>{plans.length > 0 && <Pressable accessibilityRole="button" accessibilityLabel="Clear all study tasks" onPress={confirmClear} style={s.clear}><Trash2 color={c.error} size={16} /><Text style={s.clearText}>Clear all</Text></Pressable>}</View>
      {plans.length ? plans.map(plan => <Pressable key={plan.id} accessibilityRole="checkbox" accessibilityState={{ checked: plan.completed, disabled: busyPlanId === plan.id }} disabled={busyPlanId === plan.id} onPress={() => void togglePlan(plan)} style={s.plan}><View style={[s.checkbox, plan.completed && s.checked]}>{plan.completed && <Check color={c.background} size={15} />}</View><View style={{ flex: 1 }}><Text style={[s.planTitle, plan.completed && s.completed]}>{plan.topicName || plan.chapter?.name || 'Study task'}</Text><Text style={s.planMeta}>{plan.subject?.name || 'Subject'} · {readableDate(plan.planDate)} · {plan.estimatedHours}h</Text></View></Pressable>) : <Card><Body>Your tasks will appear here after you build a plan.</Body></Card>}
    </>}
  </Screen>;
}

const s = StyleSheet.create({
  back: { flexDirection: 'row', alignItems: 'center', gap: 7, marginBottom: 24, minHeight: 40 }, backText: { color: c.cyan, fontWeight: '700', fontSize: 14 },
  summary: { backgroundColor: '#10242D', borderColor: 'rgba(0,212,255,0.25)' }, summaryTop: { flexDirection: 'row', alignItems: 'center', gap: 9 }, summaryLabel: { color: c.cyan, fontSize: 11, fontWeight: '800', letterSpacing: 1.7 }, summaryValue: { color: c.text, fontSize: 47, fontWeight: '800', marginTop: 12 }, summaryTotal: { color: c.secondary, fontSize: 23 },
  heading: { color: c.text, fontSize: 18, fontWeight: '800', marginTop: 26, marginBottom: 12 }, chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 9 }, chip: { borderColor: c.border, borderWidth: 1, borderRadius: 30, paddingHorizontal: 14, paddingVertical: 11, backgroundColor: c.surface }, chipSelected: { borderColor: c.cyan, backgroundColor: c.cyanSoft }, chipText: { color: c.secondary, fontWeight: '700', fontSize: 13 }, chipTextSelected: { color: c.cyan },
  selectAll: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingBottom: 12, borderBottomWidth: 1, borderBottomColor: c.border }, selectAllText: { color: c.cyan, fontWeight: '700', fontSize: 13 }, count: { color: c.secondary, fontSize: 12 }, chapter: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 13, borderBottomWidth: 1, borderBottomColor: c.border }, checkbox: { width: 24, height: 24, borderRadius: 7, borderWidth: 1, borderColor: c.muted, alignItems: 'center', justifyContent: 'center' }, checked: { backgroundColor: c.cyan, borderColor: c.cyan }, chapterName: { flex: 1, color: c.text, fontWeight: '600', fontSize: 14 },
  fieldLabel: { color: c.muted, fontWeight: '800', letterSpacing: 1.4, fontSize: 10, marginBottom: 7 }, input: { color: c.text, borderColor: c.border, borderWidth: 1, borderRadius: 11, backgroundColor: c.elevated, minHeight: 50, paddingHorizontal: 14, fontSize: 16, marginBottom: 17 }, datePresets: { flexDirection: 'row', gap: 9 }, preset: { borderRadius: 9, backgroundColor: c.cyanSoft, paddingHorizontal: 13, paddingVertical: 10 }, presetText: { color: c.cyan, fontSize: 12, fontWeight: '700' }, stepper: { flexDirection: 'row', alignItems: 'center', gap: 18 }, stepButton: { width: 48, height: 48, borderRadius: 12, backgroundColor: c.elevated, borderColor: c.border, borderWidth: 1, alignItems: 'center', justifyContent: 'center' }, hours: { color: c.text, fontSize: 22, fontWeight: '800', minWidth: 39, textAlign: 'center' },
  result: { color: c.success, fontSize: 13, lineHeight: 20, marginTop: 13 }, savedHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }, clear: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 14 }, clearText: { color: c.error, fontSize: 12, fontWeight: '700' }, plan: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: c.surface, borderColor: c.border, borderWidth: 1, borderRadius: 13, padding: 14, marginBottom: 9 }, planTitle: { color: c.text, fontSize: 14, fontWeight: '700' }, completed: { textDecorationLine: 'line-through', color: c.muted }, planMeta: { color: c.secondary, fontSize: 11, marginTop: 4 },
});
