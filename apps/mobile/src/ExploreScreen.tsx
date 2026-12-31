import { useEffect, useState } from 'react';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { ArrowLeft, ArrowRight, BookOpen, CalendarDays, Clock3, FileText, Play, Video } from 'lucide-react-native';
import { getAccessToken, refreshSession } from './auth';
import { API_BASE_URL, colors as c } from './theme';
import { Button, Card, ErrorText, Eyebrow, FeatureRow, Loading, Screen, Title } from './ui';

type Mode = 'menu' | 'chrono' | 'guess' | 'videos';
type ChronoEvent = { id: string; year: string; title: string; bullets: string[]; importance: string; recall: { question: string; options: string[] } };
type Chrono = { index: number; total: number; freeDates: number; fullAccess: boolean; event: ChronoEvent };
type GuessSubject = { id: string; name: string; examDuration: number; papers: number; locked: boolean };
type Paper = { subject: string; subjectId: string; paperNumber: number; year: string; totalMarks: number; sections: { name: string; instructions: string; questions: { number: string; text: string; marks: number; options?: string[]; subQuestions?: { number: string; text: string; marks: number; options?: string[] }[] }[] }[] };
type AnswerKey = { answers: { questionNumber: string; answer: string }[] };
type VideoItem = { title: string; videoId: string };
type VideoSubject = { subject: string; oneshot: { videos: VideoItem[] }; marathon: { videos: VideoItem[] }; competency: { videos: VideoItem[] } };
type VideoList = { subjects: VideoSubject[]; allSubjectMarathon: VideoItem[] };

async function request<T>(path: string, method: 'GET' | 'POST' = 'GET', data?: object): Promise<T> {
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const token = getAccessToken();
    const response = await fetch(`${API_BASE_URL}/api/mobile/explore/${path}`, {
      method,
      headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(data ? { 'Content-Type': 'application/json' } : {}) },
      ...(data ? { body: JSON.stringify(data) } : {}),
    });
    if (response.status === 401 && attempt === 0 && await refreshSession()) continue;
    const body = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(body.error || 'Could not load this feature.');
    return body as T;
  }
  throw new Error('Please sign in again.');
}

function timeLabel(seconds: number) {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  return `${h ? `${h}:` : ''}${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export default function ExploreScreen({ onUpgrade, initialMode = 'menu', standalone = false }: { onUpgrade: () => void; initialMode?: Mode; standalone?: boolean }) {
  const [mode, setMode] = useState<Mode>(initialMode);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [chrono, setChrono] = useState<Chrono | null>(null);
  const [choice, setChoice] = useState<number | null>(null);
  const [correct, setCorrect] = useState<number | null>(null);
  const [guessSubjects, setGuessSubjects] = useState<GuessSubject[]>([]);
  const [readingMinutes, setReadingMinutes] = useState(15);
  const [paper, setPaper] = useState<Paper | null>(null);
  const [answerKey, setAnswerKey] = useState<AnswerKey | null>(null);
  const [examDuration, setExamDuration] = useState(0);
  const [phase, setPhase] = useState<'intro' | 'reading' | 'exam' | 'answers'>('intro');
  const [seconds, setSeconds] = useState(0);
  const [videos, setVideos] = useState<VideoList | null>(null);
  const [videoSubject, setVideoSubject] = useState('');
  const [category, setCategory] = useState<'oneshot' | 'marathon' | 'competency'>('oneshot');

  useEffect(() => {
    if ((phase !== 'reading' && phase !== 'exam') || !paper) return;
    if (seconds <= 0) { if (phase === 'reading') { setPhase('exam'); setSeconds(examDuration * 60); } else void finishPaper(); return; }
    const id = setTimeout(() => setSeconds(seconds - 1), 1000);
    return () => clearTimeout(id);
  }, [seconds, phase, paper]);

  async function run(task: () => Promise<void>) {
    setBusy(true); setError('');
    try { await task(); }
    catch (reason) {
      const message = reason instanceof Error ? reason.message : 'Please try again.';
      if (message.includes('FREE_PREVIEW_LIMIT_REACHED')) onUpgrade();
      else setError(message);
    } finally { setBusy(false); }
  }

  function enter(next: Mode) {
    setMode(next); setError('');
    if (next === 'chrono' && !chrono) void loadChrono(0);
    if (next === 'guess' && !guessSubjects.length) void run(async () => { const result = await request<{ subjects: GuessSubject[]; readingMinutes: number }>('guess'); setGuessSubjects(result.subjects); setReadingMinutes(result.readingMinutes); });
    if (next === 'videos' && !videos) void run(async () => setVideos(await request<VideoList>('videos')));
  }
  useEffect(() => { if (initialMode !== 'menu') enter(initialMode); }, [initialMode]);
  function back() { if (mode === 'guess' && paper) { setPaper(null); setAnswerKey(null); setPhase('intro'); setSeconds(0); } else setMode('menu'); setError(''); }
  async function loadChrono(index: number) {
    await run(async () => { setChrono(await request<Chrono>(`chrono?index=${index}`)); setChoice(null); setCorrect(null); });
  }
  async function answerRecall(index: number) {
    if (!chrono || choice !== null) return;
    await run(async () => { const result = await request<{ correct: boolean; correctIndex: number }>('chrono', 'POST', { index: chrono.index, selected: index }); setChoice(index); setCorrect(result.correctIndex); });
  }
  async function openPaper(subject: GuessSubject, number: number) {
    if (subject.locked) { onUpgrade(); return; }
    await run(async () => { const result = await request<{ paper: Paper; examDuration: number }>(`guess?subject=${encodeURIComponent(subject.id)}&paper=${number}`); setPaper(result.paper); setExamDuration(result.examDuration); setAnswerKey(null); setPhase('intro'); setSeconds(0); });
  }
  async function finishPaper() {
    if (!paper) return;
    setPhase('answers'); setSeconds(0);
    await run(async () => { const result = await request<{ answerKey: AnswerKey }>(`guess/answers?subject=${encodeURIComponent(paper.subjectId || guessSubjects.find(item => item.name === paper.subject)?.id || '')}&paper=${paper.paperNumber}`); setAnswerKey(result.answerKey); });
  }
  function startExam() { setPhase('exam'); setSeconds(examDuration * 60); }
  async function openVideo(item: VideoItem) {
    if (!/^[A-Za-z0-9_-]{11}$/.test(item.videoId)) { setError('This lesson link is unavailable.'); return; }
    try { await Linking.openURL(`https://www.youtube.com/watch?v=${item.videoId}`); }
    catch { setError('Could not open the video lesson.'); }
  }

  return <Screen>
    <Eyebrow>STUDY & PRACTICE</Eyebrow>
    <Title subtitle="Useful tools for learning, revision, and exam practice.">{standalone ? mode === 'chrono' ? 'ChronoScroll' : mode === 'guess' ? 'Guess Papers' : mode === 'videos' ? 'Video Lectures' : 'Explore' : 'Keep curiosity going.'}</Title>
    {mode !== 'menu' && (!standalone || (mode === 'guess' && !!paper)) && <Pressable accessibilityRole="button" onPress={back} style={s.back}><ArrowLeft color={c.cyan} size={18} /><Text style={s.backText}>{paper ? 'Subjects' : 'Explore'}</Text></Pressable>}
    <ErrorText message={error} />
    {busy && <Loading />}
    {mode === 'menu' && <Card>
      <FeatureRow icon={CalendarDays} title="ChronoScroll" detail="History dates and quick recall" right="Open ›" onPress={() => enter('chrono')} />
      <FeatureRow icon={FileText} title="Guess Papers" detail="ICSE specimen-style exam practice" right="Open ›" onPress={() => enter('guess')} />
      <FeatureRow icon={Video} title="Video Lectures" detail="Subject-wise lessons and marathons" right="Open ›" onPress={() => enter('videos')} />
    </Card>}

    {mode === 'chrono' && chrono && <>
      <Text style={s.section}>CHRONOSCROLL · {chrono.index + 1} / {chrono.total}</Text>
      <Card><Text style={s.date}>{chrono.event.year}</Text><Text style={s.heading}>{chrono.event.title}</Text><Text style={s.body}>{chrono.event.importance}</Text>{chrono.event.bullets.map((bullet, index) => <View key={index} style={s.bullet}><View style={s.dot} /><Text style={[s.body, { flex: 1 }]}>{bullet}</Text></View>)}</Card>
      <Card style={{ marginTop: 14 }}><Text style={s.smallHeading}>QUICK RECALL</Text><Text style={s.question}>{chrono.event.recall.question}</Text>{chrono.event.recall.options.map((option, index) => <Pressable key={index} accessibilityRole="radio" accessibilityState={{ selected: choice === index }} onPress={() => void answerRecall(index)} style={[s.option, choice === index && { borderColor: index === correct ? c.success : c.error }]}><Text style={s.optionText}>{option}</Text></Pressable>)}{correct !== null && <Text style={[s.feedback, { color: choice === correct ? c.success : c.error }]}>{choice === correct ? 'Correct.' : `Answer: ${chrono.event.recall.options[correct]}`}</Text>}</Card>
      <View style={s.actions}><Button label="Previous" variant="secondary" onPress={() => void loadChrono(chrono.index - 1)} disabled={chrono.index === 0} style={{ flex: 1 }} /><Button label="Next date" icon={ArrowRight} onPress={() => void loadChrono(chrono.index + 1)} disabled={chrono.index >= chrono.total - 1} style={{ flex: 1 }} /></View>
      {!chrono.fullAccess && <Text style={s.note}>First {chrono.freeDates} dates are free. Pro unlocks the timeline.</Text>}
    </>}

    {mode === 'guess' && !paper && <><Text style={s.section}>GUESS PAPERS</Text><Text style={s.note}>Physics is available in the free preview. Each paper has {readingMinutes} minutes of reading time followed by a timed exam.</Text>{guessSubjects.map(subject => <Card key={subject.id} style={{ marginBottom: 11 }}><View style={s.row}><View style={{ flex: 1 }}><Text style={s.subject}>{subject.name}</Text><Text style={s.note}>{subject.examDuration} min exam · {subject.papers} papers{subject.locked ? ' · Pro' : ''}</Text></View>{subject.locked && <BookOpen color={c.muted} size={18} />}</View><View style={s.actions}>{Array.from({ length: subject.papers }, (_, index) => <Button key={index} label={`Paper ${index + 1}`} variant={subject.locked ? 'quiet' : 'secondary'} onPress={() => void openPaper(subject, index + 1)} style={{ flex: 1 }} />)}</View></Card>)}</>}
    {mode === 'guess' && paper && <><Text style={s.section}>{paper.subject.toUpperCase()} · PAPER {paper.paperNumber}</Text><Text style={s.heading}>{phase === 'intro' ? 'Ready to begin?' : phase === 'answers' ? 'Answer key' : phase === 'reading' ? 'Reading time' : 'Exam time'}</Text><Text style={s.note}>{paper.year} · {paper.totalMarks} marks{phase === 'reading' || phase === 'exam' ? ` · ${timeLabel(seconds)} remaining` : ''}</Text>{phase === 'intro' && <Card><Text style={s.body}>Read every question first. Then start the timed exam. End early when you are ready to review the answers.</Text><Button label="Start reading time" onPress={() => { setPhase('reading'); setSeconds(readingMinutes * 60); }} style={{ marginTop: 18 }} /></Card>}{phase === 'reading' && <Button label="Start exam now" onPress={startExam} style={{ marginBottom: 16 }} />}{phase === 'exam' && <Button label="Finish and see answers" variant="secondary" onPress={() => void finishPaper()} style={{ marginBottom: 16 }} />}{phase === 'answers' && !answerKey && <Loading label="Loading answer key…" />}{paper.sections.map((section, sectionIndex) => <Card key={sectionIndex} style={{ marginBottom: 13 }}><Text style={s.smallHeading}>{section.name}</Text><Text style={s.note}>{section.instructions}</Text>{section.questions.map((question, index) => <View key={index} style={s.paperQuestion}><Text style={s.question}>{question.number}. {question.text}</Text>{question.options?.map((option, optionIndex) => <Text key={optionIndex} style={s.body}>{String.fromCharCode(65 + optionIndex)}. {option}</Text>)}{question.subQuestions?.map((part, partIndex) => <View key={partIndex} style={{ marginTop: 10 }}><Text style={s.body}>({part.number}) {part.text}</Text>{part.options?.map((option, optionIndex) => <Text key={optionIndex} style={s.body}>{String.fromCharCode(65 + optionIndex)}. {option}</Text>)}</View>)}</View>)}</Card>)}{answerKey && <><Text style={s.section}>ANSWER KEY</Text>{answerKey.answers.map((item, index) => <View key={index} style={s.answerRow}><Text style={s.answerNumber}>{item.questionNumber}</Text><Text style={[s.body, { flex: 1 }]}>{item.answer}</Text></View>)}</>}</>}

    {mode === 'videos' && videos && <><Text style={s.section}>VIDEO LECTURES</Text><Text style={s.note}>Tap a lesson to watch it in YouTube.</Text><View style={s.chips}>{videos.subjects.map(subject => <Pressable accessibilityRole="button" key={subject.subject} onPress={() => setVideoSubject(subject.subject)} style={[s.chip, videoSubject === subject.subject && s.chipActive]}><Text style={[s.chipText, videoSubject === subject.subject && { color: c.background }]}>{subject.subject}</Text></Pressable>)}</View>{videoSubject ? <><View style={s.chips}>{(['oneshot', 'marathon', 'competency'] as const).map(item => <Pressable accessibilityRole="button" key={item} onPress={() => setCategory(item)} style={[s.chip, category === item && s.chipActive]}><Text style={[s.chipText, category === item && { color: c.background }]}>{item === 'oneshot' ? 'One-shot' : item === 'marathon' ? 'Marathon' : 'Competency'}</Text></Pressable>)}</View>{(videos.subjects.find(item => item.subject === videoSubject)?.[category].videos || []).map((item, index) => <FeatureRow key={`${item.videoId}-${index}`} icon={Play} title={item.title} detail={videoSubject} right="Watch ›" onPress={() => void openVideo(item)} />)}</> : <Text style={s.note}>Choose a subject to see its lessons.</Text>}<Text style={[s.section, { marginTop: 28 }]}>ALL-SUBJECT MARATHON</Text>{videos.allSubjectMarathon.map((item, index) => <FeatureRow key={`${item.videoId}-${index}`} icon={Clock3} title={item.title} detail="Complete revision" right="Watch ›" onPress={() => void openVideo(item)} />)}</>}
  </Screen>;
}

const s = StyleSheet.create({
  back: { flexDirection: 'row', alignItems: 'center', gap: 7, minHeight: 42, marginBottom: 7 }, backText: { color: c.cyan, fontWeight: '700' },
  section: { color: c.cyan, fontSize: 11, fontWeight: '800', letterSpacing: 1.5, marginBottom: 12, marginTop: 14 },
  heading: { color: c.text, fontSize: 25, fontWeight: '800', lineHeight: 31, marginBottom: 11 },
  smallHeading: { color: c.cyan, fontSize: 11, fontWeight: '800', letterSpacing: 1.2, marginBottom: 11 },
  date: { color: c.cyan, fontSize: 14, fontWeight: '800', marginBottom: 8 }, body: { color: c.secondary, fontSize: 14, lineHeight: 21 },
  bullet: { flexDirection: 'row', gap: 10, marginTop: 11 }, dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: c.cyan, marginTop: 7 },
  question: { color: c.text, fontSize: 15, fontWeight: '700', lineHeight: 22, marginBottom: 9 },
  option: { backgroundColor: c.elevated, borderColor: c.border, borderWidth: 1, borderRadius: 11, padding: 13, marginTop: 8 }, optionText: { color: c.text, fontSize: 14 },
  feedback: { fontSize: 13, fontWeight: '700', marginTop: 12 }, actions: { flexDirection: 'row', gap: 10, marginTop: 16 },
  note: { color: c.muted, fontSize: 12, lineHeight: 19, marginBottom: 13 }, row: { flexDirection: 'row', alignItems: 'center' },
  subject: { color: c.text, fontSize: 17, fontWeight: '800' }, paperQuestion: { paddingTop: 14, marginTop: 14, borderTopWidth: 1, borderTopColor: c.border },
  answerRow: { flexDirection: 'row', gap: 14, paddingVertical: 12, borderBottomColor: c.border, borderBottomWidth: 1 }, answerNumber: { color: c.cyan, fontSize: 13, fontWeight: '800', width: 45 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 14 }, chip: { borderWidth: 1, borderColor: c.border, backgroundColor: c.surface, borderRadius: 20, paddingHorizontal: 13, paddingVertical: 9 }, chipActive: { backgroundColor: c.cyan, borderColor: c.cyan }, chipText: { color: c.text, fontSize: 12, fontWeight: '700' },
});
