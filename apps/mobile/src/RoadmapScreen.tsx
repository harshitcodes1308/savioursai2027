import { useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Check, ChevronLeft, ChevronRight } from 'lucide-react-native';
import { api, authenticated, errorMessage } from './api';
import { getAccessToken, getCurrentUser, refreshSession } from './auth';
import { API_BASE_URL, colors as c } from './theme';
import { Body, Button, Card, ErrorText, Eyebrow, Loading, Screen, Title } from './ui';

type Month = { month: string; tagline: string; brief: string; weeks: { id: string; label: string; tasks: { id: string; subject: string; task: string }[]; addons: string[] }[] };
type ReadySubject = { id: string; name: string };
type ReadyQuestion = { id: string; question: string; chapter: string; options: string[]; isBlindSpot: boolean };
type ReadyResult = { score: number; total: number; weakChapters: string[]; verdict: { label: string; headline: string; message: string }; rows: { id: string; correct: boolean; correctAnswer: number; selected: number | null }[] };
type PreboardProgress = { planId: string; currentDay: number; doneDays: number; missedDays: number; subjects: string[]; days: { day: number; phase: number; status: string; subject: string; topicRef: string }[] };
type PreboardQuestion = { id: string; text: string; type: string; options?: string[]; answer: string; marks: number };
type PreboardContent = { summary?: string; keyPoints?: string[]; revisionChecklist?: string[]; practiceHint?: string; instructions?: string; questions?: PreboardQuestion[]; totalMarks?: number; paperTitle?: string };
type PreboardTask = { plan: { id: string }; task: { id: string; day: number; phase: number; subject: string; topicRef: string; taskType: string; contentJson?: PreboardContent | null } | null; requiresUpgrade: boolean; completed: boolean };
type Activity = { totalTests: number; avgAccuracy: number; subjectsStudied: string[]; totalStudyTime: number; recentTests: { id: string; subject: string; score: number; total: number; accuracy: number; date: string }[] };
type FocusLog = { id: string; subject: string; actualDuration: number; createdAt: string };
type Section = 'mission' | 'preboard' | 'ready' | 'activity';

async function request<T>(path: string, options?: { method: 'POST'; body: object }): Promise<T> {
  for (let attempt = 0; attempt < 2; attempt++) {
    const token = getAccessToken();
    const response = await fetch(`${API_BASE_URL}/api/mobile/roadmap${path}`, {
      method: options?.method || 'GET',
      headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(options ? { 'Content-Type': 'application/json' } : {}) },
      ...(options ? { body: JSON.stringify(options.body) } : {}),
    });
    if (response.status === 401 && attempt === 0 && await refreshSession()) continue;
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || 'Could not load this feature.');
    return data as T;
  }
  throw new Error('Please sign in again.');
}

export default function RoadmapScreen({ onUpgrade, initialSection = 'mission', standalone = false }: { onUpgrade: () => void; initialSection?: Section; standalone?: boolean }) {
  const [section, setSection] = useState<Section>(initialSection);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [months, setMonths] = useState<Month[]>([]);
  const [monthIndex, setMonthIndex] = useState(0);
  const [checked, setChecked] = useState<Record<string, boolean>>({});
  const [progress, setProgress] = useState<PreboardProgress | null>(null);
  const [today, setToday] = useState<PreboardTask | null>(null);
  const [enrolSubjects, setEnrolSubjects] = useState<string[]>(['Physics', 'Chemistry', 'Mathematics']);
  const [readySubjects, setReadySubjects] = useState<ReadySubject[]>([]);
  const [readySubject, setReadySubject] = useState<ReadySubject | null>(null);
  const [questions, setQuestions] = useState<ReadyQuestion[]>([]);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [questionIndex, setQuestionIndex] = useState(0);
  const [readyResult, setReadyResult] = useState<ReadyResult | null>(null);
  const [activity, setActivity] = useState<Activity | null>(null);
  const [focusLogs, setFocusLogs] = useState<FocusLog[]>([]);
  const [taskChecks, setTaskChecks] = useState<Record<number, boolean>>({});
  const [paid, setPaid] = useState(false);
  const [practiceAnswers, setPracticeAnswers] = useState<Record<string, string>>({});
  const [practiceSubmitted, setPracticeSubmitted] = useState(false);
  const [readyDeadline, setReadyDeadline] = useState<number | null>(null);
  const [readyRemaining, setReadyRemaining] = useState(0);

  async function run(task: () => Promise<void>) { setBusy(true); setError(''); try { await task(); } catch (reason) { setError(errorMessage(reason)); } finally { setBusy(false); } }
  const storageKey = `saviours.mission.mobile.${getCurrentUser()?.id || 'unknown'}`;
  useEffect(() => { if (initialSection === 'mission') void run(async () => { const data = await request<{ months: Month[]; currentMonth: number }>('?kind=mission'); setMonths(data.months); setMonthIndex(data.currentMonth); const saved = await AsyncStorage.getItem(storageKey); setChecked(saved ? JSON.parse(saved) : {}); }); else void switchSection(initialSection); }, [initialSection]);
  async function switchSection(next: Section) {
    setSection(next); setError('');
    if (next === 'preboard') await run(async () => {
      const [plan, task, profile] = await Promise.all([authenticated(() => api.preBoard90.getPhaseProgress.query()), authenticated(() => api.preBoard90.getTodayTask.query()), authenticated(() => api.dashboard.getProfile.query())]);
      const canUsePaid = Boolean((profile as { isPaid: boolean }).isPaid);
      setPaid(canUsePaid); setProgress(plan as PreboardProgress | null);
      let current = task as PreboardTask | null;
      if (plan && current?.requiresUpgrade && canUsePaid && !current.task?.contentJson) {
        await authenticated(() => api.preBoard90.generateDailyContent.mutate({ planId: (plan as PreboardProgress).planId, count: 1 }));
        current = await authenticated(() => api.preBoard90.getTodayTask.query()) as PreboardTask | null;
      }
      setToday(current); setPracticeAnswers({}); setPracticeSubmitted(false);
    });
    if (next === 'ready' && !readySubjects.length) await run(async () => { const data = await request<{ subjects: ReadySubject[] }>('?kind=ready-subjects'); setReadySubjects(data.subjects); });
    if (next === 'activity') await run(async () => { const [stats, logs] = await Promise.all([authenticated(() => api.profile.getStats.query()), authenticated(() => api.focus.getRecentSessions.query({ limit: 10 }))]); setActivity(stats as Activity); setFocusLogs(logs as FocusLog[]); });
  }
  function toggleMission(key: string) {
    const next = { ...checked, [key]: !checked[key] };
    setChecked(next); void AsyncStorage.setItem(storageKey, JSON.stringify(next));
  }
  function toggleEnrolSubject(name: string) { setEnrolSubjects(current => current.includes(name) ? current.filter(item => item !== name) : [...current, name]); }
  async function enroll() {
    if (!enrolSubjects.length) return setError('Choose at least one subject.');
    await run(async () => {
      const date = new Date();
      const startDate = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
      await authenticated(() => api.preBoard90.enrollPlan.mutate({ subjects: enrolSubjects, startDate }));
      setProgress(await authenticated(() => api.preBoard90.getPhaseProgress.query()) as PreboardProgress);
      setToday(await authenticated(() => api.preBoard90.getTodayTask.query()) as PreboardTask);
    });
  }
  async function finishPreboardTask() {
    if (!today?.task || !progress) return;
    if (today.requiresUpgrade && !paid) { onUpgrade(); return; }
    await run(async () => {
      await authenticated(() => api.preBoard90.submitTask.mutate({ taskId: today.task!.id, planId: progress.planId }));
      setTaskChecks({});
      setProgress(await authenticated(() => api.preBoard90.getPhaseProgress.query()) as PreboardProgress);
      setToday(await authenticated(() => api.preBoard90.getTodayTask.query()) as PreboardTask);
    });
  }
  async function startReady(subject: ReadySubject) {
    await run(async () => {
      const data = await request<{ questions: ReadyQuestion[]; timeLimitSeconds: number }>(`?kind=ready-test&subject=${encodeURIComponent(subject.id)}`);
      setReadySubject(subject); setQuestions(data.questions); setAnswers({}); setQuestionIndex(0); setReadyResult(null);
      setReadyRemaining(data.timeLimitSeconds);
      setReadyDeadline(Date.now() + data.timeLimitSeconds * 1000);
    });
  }
  async function finishReady() {
    if (!readySubject || !questions.length || readyResult || busy) return;
    await run(async () => {
      const result = await request<ReadyResult>('', { method: 'POST', body: { subject: readySubject.id, questionIds: questions.map(item => item.id), answers } });
      setReadyResult(result); setReadyDeadline(null);
    });
  }
  useEffect(() => {
    if (!readyDeadline || readyResult) return;
    const tick = () => setReadyRemaining(Math.max(0, Math.ceil((readyDeadline - Date.now()) / 1000)));
    tick(); const timer = setInterval(tick, 1000); return () => clearInterval(timer);
  }, [readyDeadline, readyResult]);
  useEffect(() => { if (readyDeadline && readyRemaining === 0 && !busy && !readyResult) void finishReady(); }, [readyRemaining, readyDeadline, busy, readyResult]);
  const month = months[monthIndex];
  const missionKeys = month?.weeks.flatMap(week => [...week.tasks.map(task => `${monthIndex}:${week.id}:${task.id}`), ...week.addons.map((_, index) => `${monthIndex}:${week.id}:a${index}`)]) || [];
  const missionDone = missionKeys.filter(key => checked[key]).length;
  return <Screen>
    <Eyebrow>YOUR JOURNEY</Eyebrow><Title subtitle="Plan, prepare, and look back at what you’ve done.">{standalone ? section === 'mission' ? 'Monthly Mission' : section === 'preboard' ? 'Pre-Board 60' : section === 'ready' ? 'Pre-Board Ready?' : 'Activity' : 'Roadmap.'}</Title>
    {!standalone && <View style={s.tabs}>{([['mission', 'Mission'], ['preboard', '60 days'], ['ready', 'Ready?'], ['activity', 'Activity']] as const).map(([key, label]) => <Pressable key={key} accessibilityRole="tab" accessibilityState={{ selected: section === key }} onPress={() => void switchSection(key)} style={[s.tab, section === key && s.tabActive]}><Text style={[s.tabText, section === key && { color: c.cyan }]}>{label}</Text></Pressable>)}</View>}
    <ErrorText message={error} />{busy && <Loading />}
    {section === 'mission' && month && <>
      <View style={s.monthNav}><Pressable accessibilityRole="button" onPress={() => setMonthIndex(Math.max(0, monthIndex - 1))} disabled={monthIndex === 0}><ChevronLeft size={23} color={monthIndex === 0 ? c.muted : c.cyan} /></Pressable><Text style={s.monthName}>{month.month}</Text><Pressable accessibilityRole="button" onPress={() => setMonthIndex(Math.min(months.length - 1, monthIndex + 1))} disabled={monthIndex === months.length - 1}><ChevronRight size={23} color={monthIndex === months.length - 1 ? c.muted : c.cyan} /></Pressable></View>
      <Card style={s.hero}><Text style={s.kicker}>{month.tagline.toUpperCase()}</Text><Text style={s.heroTitle}>{missionDone} / {missionKeys.length}</Text><Text style={s.body}>tasks completed this month</Text><View style={s.track}><View style={[s.fill, { width: `${missionKeys.length ? missionDone / missionKeys.length * 100 : 0}%` }]} /></View></Card>
      <Text style={s.bodyIntro}>{month.brief}</Text>
      {month.weeks.map(week => <Card key={week.id} style={{ marginBottom: 13 }}><Text style={s.weekTitle}>{week.label}</Text>{week.tasks.map(task => { const key = `${monthIndex}:${week.id}:${task.id}`; return <Pressable key={key} accessibilityRole="checkbox" accessibilityState={{ checked: !!checked[key] }} onPress={() => toggleMission(key)} style={s.missionTask}><View style={[s.check, checked[key] && s.checked]}>{checked[key] && <Check size={15} color={c.background} />}</View><View style={{ flex: 1 }}>{task.subject && <Text style={s.subject}>{task.subject}</Text>}<Text style={[s.taskText, checked[key] && { color: c.muted, textDecorationLine: 'line-through' }]}>{task.task}</Text></View></Pressable>; })}{week.addons.map((addon, index) => { const key = `${monthIndex}:${week.id}:a${index}`; return <Pressable key={key} accessibilityRole="checkbox" accessibilityState={{ checked: !!checked[key] }} onPress={() => toggleMission(key)} style={s.missionTask}><View style={[s.check, checked[key] && s.checked]}>{checked[key] && <Check size={15} color={c.background} />}</View><Text style={[s.taskText, { flex: 1 }, checked[key] && { color: c.muted, textDecorationLine: 'line-through' }]}>{addon}</Text></Pressable>; })}</Card>)}
      <Text style={s.footnote}>Mission checkmarks are saved on this phone.</Text>
    </>}
    {section === 'preboard' && !busy && (progress ? <>
      <Card style={s.hero}><Text style={s.kicker}>PRE-BOARD 60</Text><Text style={s.heroTitle}>Day {progress.currentDay} / 60</Text><Text style={s.body}>{progress.doneDays} days done · {progress.missedDays} missed</Text><View style={s.track}><View style={[s.fill, { width: `${progress.doneDays / 60 * 100}%` }]} /></View></Card>
      <Text style={s.heading}>Today’s task</Text>{today?.completed ? <Card><Body>You completed your 60-day programme. Keep practising.</Body></Card> : today?.task ? <Card><Text style={s.subject}>{today.task.subject} · {today.task.taskType}</Text><Text style={s.weekTitle}>{today.task.topicRef}</Text><Body>Phase {today.task.phase} · Day {today.task.day}</Body>{today.requiresUpgrade ? <Button label="Unlock the next phase" onPress={onUpgrade} style={{ marginTop: 18 }} /> : <><Text style={s.heading}>Revision checklist</Text>{(today.task.contentJson?.revisionChecklist || ['Review the chapter concepts', 'Solve practice questions', 'Recall key points without notes']).map((item, index) => <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: !!taskChecks[index] }} key={index} onPress={() => setTaskChecks(current => ({ ...current, [index]: !current[index] }))} style={s.missionTask}><View style={[s.check, taskChecks[index] && s.checked]}>{taskChecks[index] && <Check color={c.background} size={15} />}</View><Text style={[s.taskText, { flex: 1 }]}>{item}</Text></Pressable>)}<Button label="Complete today’s task" onPress={() => void finishPreboardTask()} style={{ marginTop: 17 }} /></>}</Card> : <Card><Body>No active task right now. Pull down on the web programme to refresh.</Body></Card>}
      <Text style={s.heading}>60-day track</Text><View style={s.dayGrid}>{progress.days.map(day => <View key={day.day} style={[s.day, day.status === 'DONE' && s.dayDone, day.day === progress.currentDay && s.dayCurrent]}><Text style={[s.dayText, day.status === 'DONE' && { color: c.background }]}>{day.day}</Text></View>)}</View>
    </> : <><Card style={s.hero}><Text style={s.kicker}>PRE-BOARD 60</Text><Text style={s.heroTitle}>60 days. One clear path.</Text><Body>A study, practice, and mock-paper programme leading into pre-boards.</Body></Card><Text style={s.heading}>Pick your subjects</Text><View style={s.subjectChips}>{['Physics', 'Chemistry', 'Mathematics', 'Biology', 'History & Civics', 'Geography', 'English Literature', 'English Language'].map(name => <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: enrolSubjects.includes(name) }} key={name} onPress={() => toggleEnrolSubject(name)} style={[s.chip, enrolSubjects.includes(name) && s.chipActive]}><Text style={[s.chipText, enrolSubjects.includes(name) && { color: c.background }]}>{name}</Text></Pressable>)}</View><Button label="Start Pre-Board 60" onPress={() => void enroll()} disabled={!enrolSubjects.length} style={{ marginTop: 20 }} /></>)}
    {section === 'ready' && !busy && (!readySubject ? <><Card style={s.hero}><Text style={s.kicker}>FREE READINESS CHECK</Text><Text style={s.heroTitle}>15 questions. 15 minutes.</Text><Body>See where your pre-board preparation stands today.</Body></Card><Text style={s.heading}>Choose a subject</Text>{readySubjects.map(item => <Pressable accessibilityRole="button" key={item.id} onPress={() => void startReady(item)} style={s.subjectRow}><Text style={s.subjectRowText}>{item.name}</Text><ChevronRight color={c.cyan} size={20} /></Pressable>)}</> : readyResult ? <><Card style={s.hero}><Text style={s.kicker}>{readyResult.verdict.label.toUpperCase()}</Text><Text style={s.heroTitle}>{readyResult.score} / {readyResult.total}</Text><Text style={s.body}>{readyResult.verdict.headline}</Text></Card><Text style={s.bodyIntro}>{readyResult.verdict.message}</Text>{readyResult.weakChapters.length > 0 && <><Text style={s.heading}>Revise next</Text><Card>{readyResult.weakChapters.map(item => <Text key={item} style={s.taskText}>• {item}</Text>)}</Card></>}<Button label="Try another subject" onPress={() => { setReadySubject(null); setReadyResult(null); setQuestions([]); }} style={{ marginTop: 20 }} /></> : questions.length > 0 ? <><View style={s.questionTop}><Text style={s.subject}>{readySubject.name} · {questionIndex + 1}/{questions.length}</Text><Text style={s.timer}>{String(Math.floor(readyRemaining / 60)).padStart(2, '0')}:{String(readyRemaining % 60).padStart(2, '0')}</Text></View><Text style={s.questionTitle}>{questions[questionIndex].question}</Text>{questions[questionIndex].options.map((option, index) => <Pressable accessibilityRole="radio" accessibilityState={{ selected: answers[questions[questionIndex].id] === index }} key={index} onPress={() => setAnswers(current => ({ ...current, [questions[questionIndex].id]: index }))} style={[s.option, answers[questions[questionIndex].id] === index && s.optionSelected]}><Text style={s.optionText}>{option}</Text></Pressable>)}<View style={s.questionActions}><Button label="Previous" variant="secondary" onPress={() => setQuestionIndex(Math.max(0, questionIndex - 1))} disabled={questionIndex === 0} style={{ flex: 1 }} /><Button label={questionIndex === questions.length - 1 ? 'See result' : 'Next'} onPress={() => questionIndex === questions.length - 1 ? void finishReady() : setQuestionIndex(questionIndex + 1)} style={{ flex: 1 }} /></View><Text style={s.footnote}>{Object.keys(answers).length}/{questions.length} answered</Text></> : <Loading />)}
    {section === 'activity' && !busy && activity && <><View style={s.activityGrid}><Card style={s.activityCard}><Text style={s.activityNumber}>{activity.totalTests}</Text><Text style={s.body}>tests taken</Text></Card><Card style={s.activityCard}><Text style={s.activityNumber}>{activity.avgAccuracy}%</Text><Text style={s.body}>avg accuracy</Text></Card></View><Text style={s.heading}>Recent tests</Text><Card>{activity.recentTests.length ? activity.recentTests.map(item => <View key={item.id} style={s.activityRow}><View style={{ flex: 1 }}><Text style={s.taskText}>{item.subject}</Text><Text style={s.footnote}>{new Date(item.date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}</Text></View><Text style={s.subject}>{item.score}/{item.total}</Text></View>) : <Body>No tests recorded yet.</Body>}</Card><Text style={s.heading}>Focus sessions</Text><Card>{focusLogs.length ? focusLogs.map(item => <View key={item.id} style={s.activityRow}><Text style={[s.taskText, { flex: 1 }]}>{item.subject}</Text><Text style={s.subject}>{item.actualDuration} min</Text></View>) : <Body>No focus sessions yet.</Body>}</Card></>}
  </Screen>;
}
const s = StyleSheet.create({
  tabs: { flexDirection: 'row', gap: 4, borderRadius: 13, padding: 4, backgroundColor: c.surface, borderColor: c.border, borderWidth: 1, marginBottom: 18 },
  tab: { flex: 1, minHeight: 40, alignItems: 'center', justifyContent: 'center', borderRadius: 10 }, tabActive: { backgroundColor: c.cyanSoft },
  tabText: { color: c.secondary, fontSize: 11, fontWeight: '800' },
  monthNav: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 18, marginTop: 7 },
  monthName: { color: c.text, fontSize: 23, fontWeight: '800' }, hero: { backgroundColor: '#10242D', borderColor: 'rgba(0,212,255,0.3)' },
  kicker: { color: c.cyan, fontSize: 11, fontWeight: '800', letterSpacing: 1.6 }, heroTitle: { color: c.text, fontSize: 35, fontWeight: '800', marginTop: 12 },
  body: { color: c.secondary, fontSize: 14, lineHeight: 22, marginTop: 6 }, track: { height: 6, backgroundColor: c.border, borderRadius: 4, marginTop: 17 }, fill: { height: 6, backgroundColor: c.cyan, borderRadius: 4 },
  bodyIntro: { color: c.secondary, fontSize: 14, lineHeight: 23, marginVertical: 18 }, weekTitle: { color: c.text, fontSize: 18, fontWeight: '800', marginBottom: 8 },
  missionTask: { flexDirection: 'row', gap: 11, alignItems: 'center', borderTopColor: c.border, borderTopWidth: 1, paddingVertical: 13 },
  check: { width: 24, height: 24, borderRadius: 7, borderWidth: 1, borderColor: c.muted, alignItems: 'center', justifyContent: 'center' }, checked: { backgroundColor: c.cyan, borderColor: c.cyan },
  subject: { color: c.cyan, fontSize: 12, fontWeight: '800' }, taskText: { color: c.text, fontSize: 13, lineHeight: 19, marginTop: 3 },
  footnote: { color: c.muted, fontSize: 11, lineHeight: 17, marginTop: 14 }, heading: { color: c.text, fontSize: 18, fontWeight: '800', marginTop: 25, marginBottom: 12 },
  dayGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 }, day: { width: 39, height: 39, borderRadius: 10, borderColor: c.border, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  dayDone: { backgroundColor: c.cyan, borderColor: c.cyan }, dayCurrent: { borderColor: c.cyan }, dayText: { color: c.secondary, fontSize: 12, fontWeight: '700' },
  subjectChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 }, chip: { borderRadius: 18, borderColor: c.border, borderWidth: 1, paddingHorizontal: 13, paddingVertical: 9 },
  chipActive: { backgroundColor: c.cyan, borderColor: c.cyan }, chipText: { color: c.text, fontSize: 12, fontWeight: '700' },
  subjectRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 56, borderBottomColor: c.border, borderBottomWidth: 1 }, subjectRowText: { color: c.text, fontSize: 16, fontWeight: '700' },
  questionTop: { flexDirection: 'row', justifyContent: 'space-between', marginVertical: 20 }, timer: { color: c.cyan, fontSize: 14, fontWeight: '800' },
  questionTitle: { color: c.text, fontSize: 21, lineHeight: 30, fontWeight: '700', marginBottom: 22 }, option: { borderColor: c.border, borderWidth: 1, backgroundColor: c.surface, padding: 15, borderRadius: 13, marginBottom: 9 },
  optionSelected: { borderColor: c.cyan, backgroundColor: c.cyanSoft }, optionText: { color: c.text, fontSize: 14, lineHeight: 21 }, questionActions: { flexDirection: 'row', gap: 9, marginTop: 20 },
  activityGrid: { flexDirection: 'row', gap: 9 }, activityCard: { flex: 1 }, activityNumber: { color: c.cyan, fontSize: 30, fontWeight: '800' },
  activityRow: { flexDirection: 'row', alignItems: 'center', borderBottomWidth: 1, borderBottomColor: c.border, paddingVertical: 11 },
});
