import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { ArrowLeft, ArrowRight, BookOpen, Brain, Calculator, Check, Code2, Lightbulb } from 'lucide-react-native';
import { api, authenticated, errorMessage } from './api';
import { getAccessToken, refreshSession } from './auth';
import { API_BASE_URL, colors as c } from './theme';
import { Body, Button, Card, ErrorText, Eyebrow, FeatureRow, Loading, Screen, Title } from './ui';

type Tab = 'numericals' | 'competency' | 'flip';
type NumericalChapter = { id: string; name: string; locked: boolean; topics: { id: string; name: string; locked: boolean }[] };
type NumericalTopic = { id: string; name: string; formula: string; formulaDescription: string; solvedExample: { question: string; steps: string[]; finalAnswer: string }; pyqs: { year: number; question: string; steps: string[]; finalAnswer: string }[]; aiTip: string };
type CompetencySubject = { id: string; chapters: { id: string; name: string; count: number; locked: boolean }[] };
type CompetencyQuestion = { id: string; question: string; options: string[]; chapter: string; year: number; marks: number; correctAnswer?: number };
type CompetencyAttempt = { attemptId: string; duration: number; questions: CompetencyQuestion[] };
type CompetencyResult = { result: { correct: number; totalQuestions: number; accuracy: number }; analytics: { marksScored: number; totalMarks: number; predictedScore: number; classification: string; insights: string[] }; questions: CompetencyQuestion[] };

async function mobileRequest<T>(path: string, body?: object): Promise<T> {
  for (let retry = 0; retry < 2; retry += 1) {
    const token = getAccessToken();
    const response = await fetch(`${API_BASE_URL}/api/mobile/mastery/${path}`, {
      method: body ? 'POST' : 'GET',
      headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    if (response.status === 401 && retry === 0 && await refreshSession()) continue;
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || 'Could not load this feature.');
    return data as T;
  }
  throw new Error('Please sign in again.');
}

export default function MasteryScreen({ onUpgrade, initialTab = 'numericals', standalone = false }: { onUpgrade: () => void; initialTab?: Tab; standalone?: boolean }) {
  const [tab, setTab] = useState<Tab>(initialTab);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [numericals, setNumericals] = useState<NumericalChapter[]>([]);
  const [numericalChapter, setNumericalChapter] = useState<NumericalChapter | null>(null);
  const [numericalTopic, setNumericalTopic] = useState<NumericalTopic | null>(null);
  const [revealed, setRevealed] = useState<number[]>([]);
  const [competency, setCompetency] = useState<CompetencySubject[]>([]);
  const [competencySubject, setCompetencySubject] = useState<CompetencySubject | null>(null);
  const [attempt, setAttempt] = useState<CompetencyAttempt | null>(null);
  const [questionIndex, setQuestionIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [times, setTimes] = useState<Record<string, number>>({});
  const [questionStarted, setQuestionStarted] = useState(Date.now());
  const [result, setResult] = useState<CompetencyResult | null>(null);
  const [challenge, setChallenge] = useState('');
  const [studentCode, setStudentCode] = useState('class FlipChallenge {\n    public static void main(String[] args) {\n        // Write your code\n    }\n}');
  const [hint, setHint] = useState('');
  const [hintsUsed, setHintsUsed] = useState(0);
  const [evaluation, setEvaluation] = useState('');

  async function run(task: () => Promise<void>) {
    setBusy(true); setError('');
    try { await task(); }
    catch (reason) { const message = errorMessage(reason); if (message.includes('FREE_PREVIEW_LIMIT_REACHED') || /upgrade|preview limit/i.test(message)) onUpgrade(); else setError(message); }
    finally { setBusy(false); }
  }
  async function loadNumericals() { const data = await mobileRequest<{ chapters: NumericalChapter[] }>('numericals'); setNumericals(data.chapters); }
  async function loadCompetency() { const data = await mobileRequest<{ subjects: CompetencySubject[] }>('competency'); setCompetency(data.subjects); }
  useEffect(() => { if (initialTab === 'numericals') void run(loadNumericals); else if (initialTab === 'competency') void run(loadCompetency); }, [initialTab]);
  function switchTab(next: Tab) {
    setTab(next); setError('');
    if (next === 'numericals' && !numericals.length) void run(loadNumericals);
    if (next === 'competency' && !competency.length) void run(loadCompetency);
  }
  function back() {
    setError('');
    if (tab === 'numericals') { if (numericalTopic) setNumericalTopic(null); else setNumericalChapter(null); }
    if (tab === 'competency') { if (result || attempt) { setResult(null); setAttempt(null); setAnswers({}); } else setCompetencySubject(null); }
  }
  async function openTopic(chapter: NumericalChapter, id: string) {
    const selected = chapter.topics.find((item) => item.id === id);
    if (selected?.locked) { onUpgrade(); return; }
    await run(async () => { const data = await mobileRequest<{ topic: NumericalTopic }>(`numericals?chapter=${encodeURIComponent(chapter.id)}&topic=${encodeURIComponent(id)}`); setNumericalTopic(data.topic); setRevealed([]); });
  }
  async function startCompetency(chapter: CompetencySubject['chapters'][number]) {
    if (!competencySubject) return;
    if (chapter.locked) { onUpgrade(); return; }
    await run(async () => { const data = await mobileRequest<CompetencyAttempt>('competency', { action: 'start', subject: competencySubject.id, chapter: chapter.id }); setAttempt(data); setQuestionIndex(0); setAnswers({}); setTimes({}); setResult(null); setQuestionStarted(Date.now()); });
  }
  function accountTime() {
    const question = attempt?.questions[questionIndex];
    if (!question) return times;
    const spent = Math.max(0, Math.min(1200, Math.round((Date.now() - questionStarted) / 1000)));
    const next = { ...times, [question.id]: Math.min(1200, (times[question.id] || 0) + spent) };
    setTimes(next); setQuestionStarted(Date.now());
    return next;
  }
  async function submitCompetency() {
    if (!attempt) return;
    const finalTimes = accountTime();
    await run(async () => setResult(await mobileRequest<CompetencyResult>('competency', { action: 'submit', attemptId: attempt.attemptId, answers, times: finalTimes })));
  }
  async function generateFlip() {
    await run(async () => { const data = await authenticated(() => api.flip.generateChallenge.mutate({})) as any; setChallenge(data.challenge); setHint(''); setHintsUsed(0); setEvaluation(''); });
  }
  async function requestHint() {
    if (!challenge || hintsUsed >= 3) return;
    await run(async () => { const level = hintsUsed + 1; const data = await authenticated(() => api.flip.getHint.mutate({ challengeText: challenge, hintLevel: level })) as any; setHint(data.hint); setHintsUsed(level); });
  }
  async function evaluateFlip() {
    if (!challenge || !studentCode.trim()) return setError('Write your Java solution first.');
    await run(async () => { const data = await authenticated(() => api.flip.evaluateSubmission.mutate({ challengeText: challenge, studentCode, hintsUsed })) as any; setEvaluation(`${data.passed ? 'Passed' : 'Keep practising'} · ${data.score}/100\n\n${data.evaluation}`); });
  }
  async function giveUpFlip() {
    if (!challenge) return;
    await run(async () => { const data = await authenticated(() => api.flip.giveUp.mutate({ challengeText: challenge })) as any; setEvaluation(data.solution); });
  }

  const question = attempt?.questions[questionIndex];
  const hasDetail = tab === 'numericals' ? !!(numericalChapter || numericalTopic) : tab === 'competency' ? !!(competencySubject || attempt || result) : false;
  return <Screen>
    <Eyebrow>STUDY & PRACTICE</Eyebrow><Title subtitle="Go deeper with real ICSE questions and guided practice.">{standalone ? tab === 'numericals' ? 'Numerical Mastery' : tab === 'competency' ? 'Competency Test' : 'Flip the Question' : 'Build confidence.'}</Title>
    {!standalone && <View style={s.tabs}>{([['numericals', 'Numericals'], ['competency', 'Competency'], ['flip', 'Flip Java']] as const).map(([key, label]) => <Pressable key={key} accessibilityRole="tab" accessibilityState={{ selected: tab === key }} onPress={() => switchTab(key)} style={[s.tab, tab === key && s.tabActive]}><Text style={[s.tabText, tab === key && s.tabTextActive]}>{label}</Text></Pressable>)}</View>}
    {hasDetail && <Pressable accessibilityRole="button" onPress={back} style={s.back}><ArrowLeft color={c.cyan} size={18} /><Text style={s.backText}>Back</Text></Pressable>}
    <ErrorText message={error} />{busy && <Loading />}

    {tab === 'numericals' && !busy && (!numericalChapter ? <><Text style={s.label}>PHYSICS NUMERICAL MASTERY</Text>{numericals.map((chapter) => <FeatureRow key={chapter.id} icon={Calculator} title={chapter.name} detail={`${chapter.topics.length} topics${chapter.locked ? ' · Pro' : ''}`} right="Open ›" onPress={() => chapter.locked ? onUpgrade() : setNumericalChapter(chapter)} />)}</> : !numericalTopic ? <><Text style={s.label}>{numericalChapter.name.toUpperCase()}</Text>{numericalChapter.topics.map((topic) => <FeatureRow key={topic.id} icon={Calculator} title={topic.name} detail={topic.locked ? 'Pro access' : 'Formula · example · PYQs'} right="Open ›" onPress={() => void openTopic(numericalChapter, topic.id)} />)}</> : <><Text style={s.label}>{numericalChapter.name.toUpperCase()}</Text><Text style={s.heading}>{numericalTopic.name}</Text><Card><Text style={s.small}>KEY FORMULA</Text><Text style={s.formula}>{numericalTopic.formula}</Text><Body>{numericalTopic.formulaDescription}</Body></Card><Card style={s.block}><Text style={s.small}>SOLVED EXAMPLE</Text><Text style={s.question}>{numericalTopic.solvedExample.question}</Text>{numericalTopic.solvedExample.steps.map((step, index) => <Text key={index} style={s.step}>{index + 1}. {step}</Text>)}<Text style={s.final}>Answer: {numericalTopic.solvedExample.finalAnswer}</Text></Card><Text style={s.label}>PREVIOUS YEAR QUESTIONS</Text>{numericalTopic.pyqs.map((item, index) => <Pressable key={index} accessibilityRole="button" onPress={() => setRevealed(revealed.includes(index) ? revealed.filter((id) => id !== index) : [...revealed, index])} style={s.pyq}><Text style={s.small}>{item.year} PYQ</Text><Text style={s.question}>{item.question}</Text>{revealed.includes(index) ? <>{item.steps.map((step, stepIndex) => <Text key={stepIndex} style={s.step}>{stepIndex + 1}. {step}</Text>)}<Text style={s.final}>Answer: {item.finalAnswer}</Text></> : <Text style={s.reveal}>Tap to reveal solution</Text>}</Pressable>)}<Card style={s.block}><Text style={s.small}>EXAM TIP</Text><Body>{numericalTopic.aiTip}</Body></Card></>)}

    {tab === 'competency' && !busy && (!competencySubject ? <><Text style={s.label}>COMPETENCY QUESTION BANKS</Text>{competency.map((subject) => <FeatureRow key={subject.id} icon={Brain} title={subject.id} detail={`${subject.chapters.reduce((sum, item) => sum + item.count, 0)} questions`} right="Open ›" onPress={() => setCompetencySubject(subject)} />)}</> : !attempt ? <><Text style={s.label}>{competencySubject.id.toUpperCase()}</Text><Text style={s.note}>The first chapter is free to try. Every answer is scored on the server and saved to your account.</Text>{competencySubject.chapters.map((chapter) => <FeatureRow key={chapter.id} icon={BookOpen} title={chapter.name} detail={`${chapter.count} questions${chapter.locked ? ' · Pro' : ''}`} right="Start ›" onPress={() => void startCompetency(chapter)} />)}</> : result ? <><Text style={s.label}>COMPETENCY RESULT</Text><Card><Text style={s.score}>{result.result.correct}/{result.result.totalQuestions}</Text><Text style={s.note}>{Math.round(result.result.accuracy)}% accuracy · {result.analytics.marksScored}/{result.analytics.totalMarks} marks</Text><Text style={s.final}>{result.analytics.classification}</Text></Card>{result.analytics.insights.map((insight, index) => <Text key={index} style={s.step}>• {insight}</Text>)}{result.questions.map((item, index) => <Card key={item.id} style={s.block}><Text style={s.small}>Q{index + 1} · {item.marks} MARKS</Text><Text style={s.question}>{item.question}</Text><Text style={s.step}>Your answer: {answers[item.id] === undefined ? 'Not answered' : item.options[answers[item.id]]}</Text><Text style={s.final}>Correct: {item.options[item.correctAnswer ?? 0]}</Text></Card>)}</> : question ? <><Text style={s.label}>{competencySubject.id.toUpperCase()} · {questionIndex + 1}/{attempt.questions.length}</Text><Text style={s.question}>{question.question}</Text><Text style={s.note}>{question.year} PYQ · {question.marks} marks</Text>{question.options.map((option, index) => <Pressable key={index} accessibilityRole="radio" accessibilityState={{ selected: answers[question.id] === index }} onPress={() => setAnswers({ ...answers, [question.id]: index })} style={[s.option, answers[question.id] === index && s.selected]}><View style={[s.radio, answers[question.id] === index && s.radioOn]}>{answers[question.id] === index && <Check color={c.background} size={14} />}</View><Text style={s.optionText}>{option}</Text></Pressable>)}<View style={s.actions}><Button label="Previous" variant="secondary" disabled={questionIndex === 0} onPress={() => { accountTime(); setQuestionIndex(questionIndex - 1); }} style={{ flex: 1 }} /><Button label={questionIndex === attempt.questions.length - 1 ? 'Submit' : 'Next'} icon={ArrowRight} onPress={() => questionIndex === attempt.questions.length - 1 ? void submitCompetency() : (accountTime(), setQuestionIndex(questionIndex + 1))} style={{ flex: 1 }} /></View></> : null)}

    {tab === 'flip' && <><Text style={s.label}>FLIP THE QUESTION · JAVA</Text><Text style={s.note}>Build the Java program behind a given output. Generating a challenge uses the existing AI evaluator.</Text>{!challenge ? <Card><Text style={s.question}>Ready for a Java challenge?</Text><Button label="Generate challenge" icon={Code2} onPress={() => void generateFlip()} loading={busy} /></Card> : <><Card><Text style={s.challenge}>{challenge}</Text></Card><Text style={[s.label, { marginTop: 22 }]}>YOUR JAVA SOLUTION</Text><TextInput multiline value={studentCode} onChangeText={setStudentCode} autoCapitalize="none" autoCorrect={false} textAlignVertical="top" style={s.editor} accessibilityLabel="Java code editor" /><View style={s.actions}><Button label={`Hint ${hintsUsed}/3`} icon={Lightbulb} variant="secondary" disabled={hintsUsed >= 3 || !!evaluation} onPress={() => void requestHint()} style={{ flex: 1 }} /><Button label="Give up" variant="quiet" onPress={() => void giveUpFlip()} style={{ flex: 1 }} /></View>{!!hint && <Card style={s.block}><Text style={s.small}>HINT</Text><Text style={s.challenge}>{hint}</Text></Card>}<Button label="Evaluate code" onPress={() => void evaluateFlip()} loading={busy} style={{ marginTop: 17 }} />{!!evaluation && <Card style={s.block}><Text style={s.small}>FEEDBACK</Text><Text style={s.challenge}>{evaluation}</Text></Card>}<Button label="New challenge" variant="secondary" onPress={() => void generateFlip()} style={{ marginTop: 14 }} /></>}</>}
  </Screen>;
}

const s = StyleSheet.create({
  tabs: { flexDirection: 'row', backgroundColor: c.surface, borderColor: c.border, borderWidth: 1, borderRadius: 13, padding: 4, marginBottom: 22 }, tab: { flex: 1, minHeight: 42, alignItems: 'center', justifyContent: 'center', borderRadius: 10 }, tabActive: { backgroundColor: c.cyanSoft }, tabText: { color: c.secondary, fontSize: 12, fontWeight: '700' }, tabTextActive: { color: c.cyan },
  back: { flexDirection: 'row', alignItems: 'center', gap: 7, minHeight: 42 }, backText: { color: c.cyan, fontWeight: '700' }, label: { color: c.cyan, fontSize: 11, fontWeight: '800', letterSpacing: 1.3, marginBottom: 12, marginTop: 10 },
  heading: { color: c.text, fontSize: 27, fontWeight: '800', lineHeight: 33, marginBottom: 17 }, small: { color: c.cyan, fontSize: 10, fontWeight: '800', letterSpacing: 1.1, marginBottom: 10 }, formula: { color: c.text, fontSize: 28, fontWeight: '800', marginBottom: 10 },
  block: { marginTop: 14 }, question: { color: c.text, fontSize: 16, fontWeight: '700', lineHeight: 24, marginBottom: 13 }, step: { color: c.secondary, fontSize: 13, lineHeight: 21, marginTop: 7 }, final: { color: c.success, fontSize: 14, fontWeight: '800', marginTop: 14 }, reveal: { color: c.cyan, fontSize: 12, fontWeight: '700', marginTop: 9 }, pyq: { backgroundColor: c.surface, borderColor: c.border, borderWidth: 1, borderRadius: 16, padding: 18, marginBottom: 11 },
  note: { color: c.secondary, fontSize: 13, lineHeight: 20, marginBottom: 16 }, score: { color: c.text, fontSize: 53, fontWeight: '800' }, option: { flexDirection: 'row', gap: 12, alignItems: 'center', borderColor: c.border, borderWidth: 1, backgroundColor: c.surface, borderRadius: 13, padding: 14, marginBottom: 9 }, selected: { borderColor: c.cyan, backgroundColor: c.cyanSoft }, optionText: { color: c.text, fontSize: 14, flex: 1 }, radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 1, borderColor: c.border, alignItems: 'center', justifyContent: 'center' }, radioOn: { backgroundColor: c.cyan, borderColor: c.cyan }, actions: { flexDirection: 'row', gap: 10, marginTop: 17 },
  challenge: { color: c.text, fontSize: 13, lineHeight: 20 }, editor: { minHeight: 260, backgroundColor: '#0A0E19', color: c.text, borderWidth: 1, borderColor: c.border, borderRadius: 14, padding: 15, fontSize: 13, lineHeight: 20, fontFamily: 'monospace' },
});
