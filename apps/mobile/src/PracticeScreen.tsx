import { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ArrowRight, Check } from 'lucide-react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { api, authenticated, errorMessage } from './api';
import { colors as c } from './theme';
import { Body, Button, Card, ErrorText, Eyebrow, Loading, Screen, Title } from './ui';

type Chapter = { id: string; name: string; questionCount: number };
type Subject = { id: string; name: string; chapters: Chapter[]; questionCount: number };
type Question = { id: string; question: string; options: string[]; chapter: string; correctAnswer?: number; explanation?: string };
type Attempt = { attemptId: string; questions: Question[]; duration: number; startedAt?: Date | string; status?: string; answers?: Record<string, number> };
type Result = { result: { correct: number; totalQuestions: number; accuracy: number }; questions: Question[] };
type History = { attemptId: string; subject: string; result: { correct: number; totalQuestions: number; accuracy: number } };

export default function PracticeScreen({ onUpgrade }: { onUpgrade: () => void }) {
  const [catalog, setCatalog] = useState<Subject[]>([]);
  const [history, setHistory] = useState<History[]>([]);
  const [subjectId, setSubjectId] = useState('');
  const [chapters, setChapters] = useState<string[]>([]);
  const [attempt, setAttempt] = useState<Attempt | null>(null);
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [deadline, setDeadline] = useState<number | null>(null);
  const [remaining, setRemaining] = useState(0);
  const timeoutSubmitted = useRef(false);
  const [result, setResult] = useState<Result | null>(null);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');
  const subject = catalog.find(item => item.id === subjectId);
  const question = attempt?.questions[index];
  const load = useCallback(async () => {
    setBusy(true); setError('');
    try {
      const [subjects, past] = await Promise.all([authenticated(() => api.mobilePractice.catalog.query()), authenticated(() => api.mobilePractice.history.query())]);
      setCatalog(subjects as Subject[]); setHistory(past as History[]);
      const savedId = await AsyncStorage.getItem('saviours.mobile.test-attempt');
      if (savedId) {
        const saved = await authenticated(() => api.mobilePractice.attempt.query({ attemptId: savedId })) as Attempt;
        if (saved.status === 'IN_PROGRESS') {
          setAttempt(saved); setAnswers(saved.answers || {});
          timeoutSubmitted.current = false;
          setDeadline(new Date(saved.startedAt || Date.now()).getTime() + saved.duration * 60_000);
          setRemaining(Math.max(0, Math.ceil((new Date(saved.startedAt || Date.now()).getTime() + saved.duration * 60_000 - Date.now()) / 1000)));
        } else await AsyncStorage.removeItem('saviours.mobile.test-attempt');
      }
    } catch (reason) { setError(errorMessage(reason)); }
    finally { setBusy(false); }
  }, []);
  useEffect(() => { void load(); }, [load]);
  function toggleChapter(id: string) { setChapters(current => current.includes(id) ? current.filter(value => value !== id) : [...current, id]); }
  async function start() {
    if (!subjectId || !chapters.length) return setError('Choose a subject and at least one chapter.');
    setBusy(true); setError('');
    try {
      const started = await authenticated(() => api.mobilePractice.start.mutate({ subject: subjectId, chapters, totalQuestions: 10, duration: 20 }));
      setAttempt(started as Attempt); setIndex(0); setAnswers({}); setResult(null);
      timeoutSubmitted.current = false;
      setDeadline(Date.now() + (started as Attempt).duration * 60_000);
      setRemaining((started as Attempt).duration * 60);
      await AsyncStorage.setItem('saviours.mobile.test-attempt', (started as Attempt).attemptId);
    } catch (reason) {
      const message = errorMessage(reason); setError(message);
      if (/upgrade|limit|preview|requires/i.test(message)) onUpgrade();
    } finally { setBusy(false); }
  }
  function choose(answer: number) {
    if (!attempt || !question) return;
    setAnswers(current => ({ ...current, [question.id]: answer }));
    void authenticated(() => api.mobilePractice.answer.mutate({ attemptId: attempt.attemptId, questionId: question.id, answer })).catch(reason => setError(errorMessage(reason)));
  }
  async function submit() {
    if (!attempt) return;
    setBusy(true); setError('');
    try { setResult(await authenticated(() => api.mobilePractice.submit.mutate({ attemptId: attempt.attemptId, answers })) as Result); await AsyncStorage.removeItem('saviours.mobile.test-attempt'); }
    catch (reason) { setError(errorMessage(reason)); }
    finally { setBusy(false); }
  }
  function reset() { setAttempt(null); setResult(null); setAnswers({}); setIndex(0); setDeadline(null); void load(); }
  useEffect(() => {
    if (!attempt || !deadline || result) return;
    const tick = () => {
      const next = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
      setRemaining(next);
      if (next === 0 && !timeoutSubmitted.current) { timeoutSubmitted.current = true; void submit(); }
    };
    tick(); const timer = setInterval(tick, 1000); return () => clearInterval(timer);
  }, [attempt, deadline, result, answers]);
  if (result) return <Screen><Eyebrow>TEST COMPLETE</Eyebrow><Title subtitle="Here is how you did.">Your result.</Title><Card style={s.result}><Text style={s.score}>{result.result.correct}<Text style={s.scoreOf}> / {result.result.totalQuestions}</Text></Text><Text style={s.resultLabel}>correct answers · {Math.round(result.result.accuracy)}% accuracy</Text></Card><Text style={s.heading}>Review answers</Text>{result.questions.map((item, position) => <Card key={item.id} style={{ marginBottom: 10 }}><Text style={s.questionCount}>QUESTION {position + 1}</Text><Text style={s.question}>{item.question}</Text><Text style={s.review}>Your answer: {answers[item.id] === undefined ? 'Not answered' : item.options[answers[item.id]]}</Text><Text style={[s.review, { color: c.success }]}>Correct: {item.options[item.correctAnswer ?? 0]}</Text>{item.explanation && <Body>{item.explanation}</Body>}</Card>)}<Button label="Start another test" onPress={reset} style={{ marginTop: 12 }} /></Screen>;

  if (attempt && question) return <Screen><View style={s.quizTop}><Text style={s.quizProgress}>{index + 1} / {attempt.questions.length}</Text><Text style={s.quizProgress}>{String(Math.floor(remaining / 60)).padStart(2, '0')}:{String(remaining % 60).padStart(2, '0')}</Text></View><View style={s.progress}><View style={[s.progressFill, { width: `${(index + 1) / attempt.questions.length * 100}%` }]} /></View><Eyebrow>{question.chapter}</Eyebrow><Text style={s.question}>{question.question}</Text><ErrorText message={error} />{question.options.map((option, optionIndex) => <Pressable accessibilityRole="radio" accessibilityState={{ selected: answers[question.id] === optionIndex }} key={optionIndex} onPress={() => choose(optionIndex)} style={[s.option, answers[question.id] === optionIndex && s.selected]}><View style={[s.radio, answers[question.id] === optionIndex && s.radioSelected]}>{answers[question.id] === optionIndex && <Check color={c.background} size={14} />}</View><Text style={s.optionText}>{option}</Text></Pressable>)}<View style={s.actions}><Button label="Previous" variant="secondary" onPress={() => setIndex(Math.max(0, index - 1))} disabled={index === 0} style={{ flex: 1 }} /><Button label={index === attempt.questions.length - 1 ? 'Submit test' : 'Next'} icon={ArrowRight} onPress={() => index === attempt.questions.length - 1 ? void submit() : setIndex(index + 1)} loading={busy} style={{ flex: 1 }} /></View><Text style={s.answerCount}>{Object.keys(answers).length} of {attempt.questions.length} answered</Text></Screen>;

  return <Screen refresh={() => void load()} refreshing={busy}>
    <Eyebrow>QUESTION BANK PRACTICE</Eyebrow><Title subtitle="Build a test from the same ICSE banks as the website.">Practice with purpose.</Title><ErrorText message={error} />
    {busy && !catalog.length ? <Loading /> : <>
      <Text style={s.heading}>Choose a subject</Text><View style={s.chips}>{catalog.map(item => <Pressable accessibilityRole="button" key={item.id} onPress={() => { setSubjectId(item.id); setChapters([]); }} style={[s.chip, item.id === subjectId && s.chipActive]}><Text style={[s.chipText, item.id === subjectId && { color: c.background }]}>{item.name}</Text></Pressable>)}</View>
      {subject && <><Text style={s.heading}>Choose chapters</Text><Card>{subject.chapters.map((chapter) => <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: chapters.includes(chapter.id) }} key={chapter.id} onPress={() => toggleChapter(chapter.id)} style={s.chapter}><View style={[s.radio, chapters.includes(chapter.id) && s.radioSelected]}>{chapters.includes(chapter.id) && <Check color={c.background} size={14} />}</View><View style={{ flex: 1 }}><Text style={s.chapterText}>{chapter.name}</Text><Text style={s.chapterMeta}>{chapter.questionCount} questions</Text></View></Pressable>)}</Card><Text style={s.note}>10 questions · 20 minutes · your results are saved</Text><Button label="Start test" icon={ArrowRight} onPress={() => void start()} loading={busy} disabled={!chapters.length} /></>}
      {!!history.length && <><Text style={s.heading}>Recent results</Text><Card>{history.slice(0, 5).map(item => <View key={item.attemptId} style={s.history}><Text style={s.historySubject}>{item.subject}</Text><Text style={s.historyScore}>{item.result.correct}/{item.result.totalQuestions}</Text></View>)}</Card></>}
      {!catalog.length && !busy && !error && <Body>No question banks available right now.</Body>}
    </>}
  </Screen>;
}
const s = StyleSheet.create({
  heading: { color: c.text, fontSize: 18, fontWeight: '800', marginTop: 22, marginBottom: 12 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 9 },
  chip: { borderWidth: 1, borderColor: c.border, backgroundColor: c.surface, borderRadius: 20, paddingHorizontal: 14, paddingVertical: 10 },
  chipActive: { backgroundColor: c.cyan, borderColor: c.cyan }, chipText: { color: c.text, fontSize: 13, fontWeight: '700' },
  chapter: { flexDirection: 'row', gap: 12, alignItems: 'center', paddingVertical: 13, borderBottomWidth: 1, borderColor: c.border },
  chapterText: { color: c.text, fontSize: 14, fontWeight: '700' }, chapterMeta: { color: c.secondary, fontSize: 11, marginTop: 4 },
  radio: { width: 24, height: 24, borderRadius: 12, borderColor: c.border, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  radioSelected: { backgroundColor: c.cyan, borderColor: c.cyan }, note: { color: c.secondary, fontSize: 12, marginVertical: 16 },
  quizTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }, quizProgress: { color: c.cyan, fontWeight: '800' },
  progress: { height: 5, backgroundColor: c.border, borderRadius: 5, marginBottom: 30 }, progressFill: { height: 5, backgroundColor: c.cyan },
  question: { color: c.text, fontSize: 23, lineHeight: 32, fontWeight: '700', marginBottom: 22 },
  option: { flexDirection: 'row', gap: 12, alignItems: 'center', borderWidth: 1, borderColor: c.border, backgroundColor: c.surface, borderRadius: 14, padding: 16, marginBottom: 10 },
  selected: { borderColor: c.cyan, backgroundColor: c.cyanSoft }, optionText: { color: c.text, fontSize: 15, lineHeight: 22, flex: 1 },
  actions: { flexDirection: 'row', gap: 10, marginTop: 23 }, answerCount: { color: c.muted, textAlign: 'center', marginTop: 17, fontSize: 12 },
  result: { backgroundColor: '#10242D', borderColor: c.cyan }, score: { color: c.text, fontSize: 62, fontWeight: '800' }, scoreOf: { color: c.cyan, fontSize: 30 },
  resultLabel: { color: c.secondary, fontSize: 14 }, questionCount: { color: c.cyan, fontSize: 10, fontWeight: '800', letterSpacing: 2, marginBottom: 10 },
  review: { color: c.secondary, fontSize: 13, lineHeight: 19, marginBottom: 8 }, history: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 10, borderBottomWidth: 1, borderColor: c.border },
  historySubject: { color: c.text, fontSize: 14 }, historyScore: { color: c.cyan, fontSize: 14, fontWeight: '800' },
});
