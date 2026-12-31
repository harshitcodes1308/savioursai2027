import { useEffect, useState } from 'react';
import { Image, Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import Pdf from 'react-native-pdf';
import { ArrowLeft, BookOpen, ChevronRight, FileText, GraduationCap, LibraryBig, LockKeyhole, Play, RefreshCw } from 'lucide-react-native';
import { api, authenticated, errorMessage } from './api';
import { getAccessToken, refreshSession } from './auth';
import { API_BASE_URL, colors as c } from './theme';
import { Button, Card, ErrorText, Eyebrow, FeatureRow, Loading, Screen, Title } from './ui';

const contentApi = (api as any).content;

type Book = { id: string; name: string; description: string; coverUrl: string; owned: boolean };
type StudySubject = { id: string; name: string; chapters: { id: string; title: string }[] };
type StudyChapter = {
  id: string;
  title: string;
  watch: { videoUrl: string; title: string };
  revise: { summary: string; bullets: string[] };
  practice: { question: string; answer: string }[];
};
type SyllabusSubject = { id: string; name: string; description?: string | null };
type SyllabusChapter = { id: string; name: string; description?: string | null; _count?: { topics: number } };
type SyllabusTopic = { id: string; name: string; description?: string | null };
type TopicDetail = { id: string; name: string; description?: string | null; contents: { id: string; title?: string | null; content: string; type: string }[] };
type LibraryTab = 'study' | 'syllabus' | 'ebooks';

async function getMobileJson<T>(path: string): Promise<T> {
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const token = getAccessToken();
    const response = await fetch(`${API_BASE_URL}${path}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (response.status === 401 && attempt === 0 && await refreshSession()) continue;
    const body = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(body.error || 'Could not load the library.');
    return body as T;
  }
  throw new Error('Please sign in again.');
}

export default function LibraryScreen({ onUpgrade, initialTab = 'study', standalone = false }: { onUpgrade: (book?: { id: string; name: string }) => void; initialTab?: LibraryTab; standalone?: boolean }) {
  const [tab, setTab] = useState<LibraryTab>(initialTab);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [studySubjects, setStudySubjects] = useState<StudySubject[]>([]);
  const [studySubject, setStudySubject] = useState<StudySubject | null>(null);
  const [studyChapter, setStudyChapter] = useState<StudyChapter | null>(null);
  const [revealed, setRevealed] = useState<number[]>([]);
  const [syllabusSubjects, setSyllabusSubjects] = useState<SyllabusSubject[]>([]);
  const [syllabusSubject, setSyllabusSubject] = useState<SyllabusSubject | null>(null);
  const [syllabusChapters, setSyllabusChapters] = useState<SyllabusChapter[]>([]);
  const [syllabusChapter, setSyllabusChapter] = useState<SyllabusChapter | null>(null);
  const [syllabusTopics, setSyllabusTopics] = useState<SyllabusTopic[]>([]);
  const [topic, setTopic] = useState<TopicDetail | null>(null);
  const [books, setBooks] = useState<Book[]>([]);
  const [previewPages, setPreviewPages] = useState(5);
  const [reader, setReader] = useState<{ book: Book; url: string; mode: 'full' | 'preview' } | null>(null);
  const [page, setPage] = useState(1);
  const [pageCount, setPageCount] = useState(0);

  async function run(task: () => Promise<void>) {
    setBusy(true); setError('');
    try { await task(); }
    catch (reason) { setError(errorMessage(reason)); }
    finally { setBusy(false); }
  }

  async function loadStudySubjects() {
    const data = await getMobileJson<{ subjects: StudySubject[] }>('/api/mobile/study-flow');
    setStudySubjects(data.subjects);
  }
  async function loadSyllabusSubjects() {
    const result = await authenticated(() => contentApi.getSubjects.query());
    setSyllabusSubjects(result as SyllabusSubject[]);
  }
  async function loadBooks() {
    const result = await getMobileJson<{ books: Book[]; previewPages: number }>('/api/mobile/ebooks');
    setBooks(result.books);
    setPreviewPages(result.previewPages);
  }

  useEffect(() => { if (initialTab === 'study') void run(loadStudySubjects); else if (initialTab === 'syllabus') void run(loadSyllabusSubjects); else void run(loadBooks); }, [initialTab]);

  function switchTab(next: LibraryTab) {
    setTab(next); setError('');
    if (next === 'study' && studySubjects.length === 0) void run(loadStudySubjects);
    if (next === 'syllabus' && syllabusSubjects.length === 0) void run(loadSyllabusSubjects);
    if (next === 'ebooks') void run(loadBooks);
  }

  function refreshCurrentTab() {
    if (tab === 'study') void run(loadStudySubjects);
    else if (tab === 'syllabus') void run(loadSyllabusSubjects);
    else void run(loadBooks);
  }

  function goBack() {
    setError('');
    if (reader) { setReader(null); return; }
    if (tab === 'study') {
      if (studyChapter) { setStudyChapter(null); setRevealed([]); }
      else setStudySubject(null);
    } else if (tab === 'syllabus') {
      if (topic) setTopic(null);
      else if (syllabusChapter) { setSyllabusChapter(null); setSyllabusTopics([]); }
      else setSyllabusSubject(null);
    }
  }

  async function openStudyChapter(subject: StudySubject, id: string) {
    await run(async () => {
      const result = await getMobileJson<{ chapter: StudyChapter }>(`/api/mobile/study-flow?subject=${encodeURIComponent(subject.id)}&chapter=${encodeURIComponent(id)}`);
      setStudyChapter(result.chapter); setRevealed([]);
    });
  }

  async function openSyllabusSubject(subject: SyllabusSubject) {
    await run(async () => {
      const result = await authenticated(() => contentApi.getChaptersBySubject.query({ subjectId: subject.id }));
      setSyllabusSubject(subject); setSyllabusChapters(result as SyllabusChapter[]);
    });
  }
  async function openSyllabusChapter(chapter: SyllabusChapter) {
    await run(async () => {
      const result = await authenticated(() => contentApi.getTopicsByChapter.query({ chapterId: chapter.id }));
      setSyllabusChapter(chapter); setSyllabusTopics(result as SyllabusTopic[]);
    });
  }
  async function openTopic(item: SyllabusTopic) {
    await run(async () => {
      const result = await authenticated(() => contentApi.getTopicContent.query({ topicId: item.id }));
      if (!result) throw new Error('Topic not found.');
      setTopic(result as TopicDetail);
    });
  }

  async function openBook(book: Book) {
    await run(async () => {
      const result = await getMobileJson<{ mode: 'full' | 'preview'; url: string }>(`/api/ebooks/${book.id}/access`);
      setReader({ book, url: result.url, mode: result.mode });
      setPage(1); setPageCount(0);
    });
  }

  if (reader) {
    const fileUrl = new URL(reader.url);
    const localFile = fileUrl.origin === new URL(API_BASE_URL).origin && fileUrl.pathname.startsWith('/api/ebooks/');
    const token = getAccessToken();
    return <View style={s.reader}>
      <View style={s.readerHeader}>
        <Pressable accessibilityRole="button" accessibilityLabel="Back to library" onPress={goBack} style={s.backButton}><ArrowLeft color={c.text} size={22} /></Pressable>
        <View style={{ flex: 1 }}><Text numberOfLines={1} style={s.readerTitle}>{reader.book.name}</Text><Text style={s.readerMeta}>{reader.mode === 'full' ? 'Owned e-book' : `${previewPages}-page preview`} · {pageCount ? `${page} / ${pageCount}` : 'Opening…'}</Text></View>
      </View>
      <Pdf
        source={{ uri: reader.url, cache: false, ...(localFile && token ? { headers: { Authorization: `Bearer ${token}` } } : {}) }}
        onLoadComplete={(count) => setPageCount(count)}
        onPageChanged={(nextPage) => setPage(nextPage)}
        onError={(reason) => setError(errorMessage(reason))}
        style={s.pdf}
        trustAllCerts={false}
        enablePaging={false}
      />
      <ErrorText message={error} />
      {reader.mode === 'preview' && <View style={s.previewFooter}><Text style={s.previewFootnote}>Enjoying the preview? Unlock this book or get the complete Sidekick Bundle.</Text><Button label="Unlock this book" variant="secondary" onPress={() => onUpgrade({ id: reader.book.id, name: reader.book.name })} /></View>}
    </View>;
  }

  const hasDetail = tab === 'study' ? !!(studySubject || studyChapter) : tab === 'syllabus' ? !!(syllabusSubject || syllabusChapter || topic) : false;
  return <View style={{ flex: 1, backgroundColor: c.background }}>
    <Screen refresh={refreshCurrentTab} refreshing={busy}>
      <Eyebrow>THE LIBRARY</Eyebrow>
      <Title subtitle="Study at your own pace, with everything close at hand.">{standalone ? tab === 'study' ? 'Study Flow' : tab === 'ebooks' ? 'Sidekick Ebooks' : 'Subjects' : 'Learn and revise.'}</Title>
      {!standalone && <View style={s.tabs}>
        {([['study', 'Study Flow'], ['syllabus', 'Syllabus'], ['ebooks', 'Sidekick']] as const).map(([key, label]) => (
          <Pressable key={key} accessibilityRole="tab" accessibilityState={{ selected: tab === key }} onPress={() => switchTab(key)} style={[s.tab, tab === key && s.tabActive]}><Text style={[s.tabText, tab === key && s.tabTextActive]}>{label}</Text></Pressable>
        ))}
      </View>}
      {hasDetail && <Pressable accessibilityRole="button" onPress={goBack} style={s.inlineBack}><ArrowLeft color={c.cyan} size={17} /><Text style={s.inlineBackText}>Back</Text></Pressable>}
      <ErrorText message={error} />
      {busy && <Loading label="Opening library…" />}

      {tab === 'study' && !busy && (!studySubject ? <>
        <Text style={s.sectionLabel}>WATCH · REVISE · PRACTISE</Text>
        {studySubjects.map((subject) => <FeatureRow key={subject.id} icon={GraduationCap} title={subject.name} detail={`${subject.chapters.length} chapters`} right="Open ›" onPress={() => setStudySubject(subject)} />)}
      </> : !studyChapter ? <>
        <Text style={s.sectionLabel}>{studySubject.name.toUpperCase()}</Text>
        {studySubject.chapters.map((chapter, index) => <FeatureRow key={chapter.id} icon={BookOpen} title={chapter.title} detail={`Chapter ${index + 1} · watch, revise, practise`} right="Open ›" onPress={() => void openStudyChapter(studySubject, chapter.id)} />)}
      </> : <>
        <Text style={s.sectionLabel}>{studySubject.name.toUpperCase()} · STUDY FLOW</Text>
        <Text style={s.detailTitle}>{studyChapter.title}</Text>
        <Card style={{ marginBottom: 18 }}><View style={s.cardHeading}><Play color={c.cyan} size={19} /><Text style={s.cardHeadingText}>Watch</Text></View><Text style={s.body}>{studyChapter.watch.title}</Text><Button label="Open video lesson" variant="secondary" onPress={() => void Linking.openURL(studyChapter.watch.videoUrl).catch((reason) => setError(errorMessage(reason)))} style={{ marginTop: 17 }} /></Card>
        <Card style={{ marginBottom: 18 }}><View style={s.cardHeading}><BookOpen color={c.cyan} size={19} /><Text style={s.cardHeadingText}>Revise</Text></View><Text style={s.body}>{studyChapter.revise.summary}</Text>{studyChapter.revise.bullets.map((bullet, index) => <View key={`${index}-${bullet.slice(0, 8)}`} style={s.bullet}><View style={s.dot} /><Text style={s.body}>{bullet}</Text></View>)}</Card>
        <Text style={s.sectionLabel}>PRACTISE RECALL</Text>
        {studyChapter.practice.map((item, index) => <Pressable key={index} accessibilityRole="button" onPress={() => setRevealed(revealed.includes(index) ? revealed.filter((id) => id !== index) : [...revealed, index])} style={s.question}><Text style={s.questionNumber}>Q{index + 1}</Text><Text style={s.questionText}>{item.question}</Text><Text style={s.reveal}>{revealed.includes(index) ? item.answer : 'Tap to reveal answer'}</Text></Pressable>)}
      </>)}

      {tab === 'syllabus' && !busy && (!syllabusSubject ? <>
        <Text style={s.sectionLabel}>EXPLORE YOUR SUBJECTS</Text>
        {syllabusSubjects.map((subject) => <FeatureRow key={subject.id} icon={LibraryBig} title={subject.name} detail={subject.description || 'Browse chapters'} right="Open ›" onPress={() => void openSyllabusSubject(subject)} />)}
      </> : !syllabusChapter ? <>
        <Text style={s.sectionLabel}>{syllabusSubject.name.toUpperCase()}</Text>
        {syllabusChapters.map((chapter) => <FeatureRow key={chapter.id} icon={BookOpen} title={chapter.name} detail={`${chapter._count?.topics ?? 0} topics`} right="Open ›" onPress={() => void openSyllabusChapter(chapter)} />)}
      </> : !topic ? <>
        <Text style={s.sectionLabel}>{syllabusChapter.name.toUpperCase()}</Text>
        {syllabusTopics.map((item) => <FeatureRow key={item.id} icon={FileText} title={item.name} detail={item.description || 'Read topic'} right="Read ›" onPress={() => void openTopic(item)} />)}
      </> : <>
        <Text style={s.sectionLabel}>{syllabusChapter.name.toUpperCase()}</Text>
        <Text style={s.detailTitle}>{topic.name}</Text>
        {topic.description && <Text style={[s.body, { marginBottom: 16 }]}>{topic.description}</Text>}
        {topic.contents.length === 0 ? <Text style={s.empty}>Topic content is being prepared.</Text> : topic.contents.map((item) => <Card key={item.id} style={{ marginBottom: 13 }}><Text style={s.contentType}>{item.type}</Text>{item.title && <Text style={s.cardHeadingText}>{item.title}</Text>}<Text style={[s.body, { marginTop: 9 }]}>{item.content}</Text></Card>)}
      </>)}

      {tab === 'ebooks' && !busy && <>
        <Text style={s.sectionLabel}>SIDEKICK E-BOOKS · {previewPages}-PAGE FREE PREVIEW</Text>
        {books.map((book) => <Pressable key={book.id} accessibilityRole="button" onPress={() => void openBook(book)} style={({ pressed }) => [s.book, pressed && { backgroundColor: c.elevated }]}>
          <Image source={{ uri: book.coverUrl }} style={s.cover} resizeMode="cover" />
          <View style={{ flex: 1 }}><Text style={s.bookTitle}>{book.name}</Text><Text style={s.bookDescription} numberOfLines={2}>{book.description}</Text><Text style={[s.bookAccess, book.owned && { color: c.success }]}>{book.owned ? 'OWNED · READ' : 'FREE PREVIEW'}</Text></View>
          {book.owned ? <ChevronRight color={c.cyan} size={18} /> : <LockKeyhole color={c.muted} size={17} />}
        </Pressable>)}
        {books.some((book) => !book.owned) && <Card style={{ marginTop: 22 }}><Text style={s.cardHeadingText}>Want the full library?</Text><Text style={[s.body, { marginVertical: 12 }]}>Unlock every Sidekick e-book and Saviours AI Pro with the Bundle.</Text><Button label="See access options" onPress={onUpgrade} /></Card>}
      </>}
      {!busy && !error && ((tab === 'study' && studySubjects.length === 0) || (tab === 'syllabus' && syllabusSubjects.length === 0) || (tab === 'ebooks' && books.length === 0)) && <View style={s.emptyWrap}><RefreshCw color={c.muted} size={24} /><Text style={s.empty}>No content available right now. Pull down to retry.</Text></View>}
    </Screen>
  </View>;
}

const s = StyleSheet.create({
  tabs: { flexDirection: 'row', backgroundColor: c.surface, borderRadius: 13, padding: 4, borderWidth: 1, borderColor: c.border, marginBottom: 22 },
  tab: { flex: 1, minHeight: 42, justifyContent: 'center', alignItems: 'center', borderRadius: 10 },
  tabActive: { backgroundColor: c.cyanSoft },
  tabText: { color: c.secondary, fontSize: 12, fontWeight: '700' },
  tabTextActive: { color: c.cyan },
  inlineBack: { flexDirection: 'row', gap: 7, alignItems: 'center', minHeight: 39, marginBottom: 10 },
  inlineBackText: { color: c.cyan, fontSize: 14, fontWeight: '700' },
  sectionLabel: { color: c.cyan, fontSize: 10, fontWeight: '800', letterSpacing: 1.5, marginBottom: 9, marginTop: 7 },
  detailTitle: { color: c.text, fontSize: 26, fontWeight: '800', lineHeight: 31, marginBottom: 18 },
  cardHeading: { flexDirection: 'row', alignItems: 'center', gap: 9, marginBottom: 13 },
  cardHeadingText: { color: c.text, fontSize: 17, fontWeight: '800' },
  body: { color: c.secondary, fontSize: 14, lineHeight: 22 },
  bullet: { flexDirection: 'row', gap: 10, marginTop: 12 },
  dot: { width: 5, height: 5, borderRadius: 3, marginTop: 8, backgroundColor: c.cyan },
  question: { backgroundColor: c.surface, borderColor: c.border, borderWidth: 1, borderRadius: 15, padding: 17, marginBottom: 10 },
  questionNumber: { color: c.cyan, fontSize: 11, fontWeight: '800', marginBottom: 8 },
  questionText: { color: c.text, fontSize: 14, fontWeight: '700', lineHeight: 21 },
  reveal: { color: c.secondary, fontSize: 13, lineHeight: 20, marginTop: 12 },
  contentType: { color: c.cyan, fontSize: 10, fontWeight: '800', letterSpacing: 1.2, marginBottom: 9 },
  book: { backgroundColor: c.surface, borderColor: c.border, borderWidth: 1, borderRadius: 16, flexDirection: 'row', alignItems: 'center', gap: 14, padding: 12, marginBottom: 11 },
  cover: { width: 65, height: 91, borderRadius: 6, backgroundColor: c.elevated },
  bookTitle: { color: c.text, fontSize: 15, fontWeight: '800' },
  bookDescription: { color: c.secondary, fontSize: 12, lineHeight: 17, marginTop: 5 },
  bookAccess: { color: c.cyan, fontSize: 10, fontWeight: '800', letterSpacing: 0.8, marginTop: 9 },
  emptyWrap: { alignItems: 'center', padding: 30, gap: 12 },
  empty: { color: c.muted, textAlign: 'center', fontSize: 13, lineHeight: 20 },
  reader: { flex: 1, backgroundColor: c.background },
  readerHeader: { minHeight: 64, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, borderBottomWidth: 1, borderBottomColor: c.border },
  backButton: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center' },
  readerTitle: { color: c.text, fontSize: 16, fontWeight: '800' },
  readerMeta: { color: c.secondary, fontSize: 11, marginTop: 4 },
  pdf: { flex: 1, backgroundColor: c.elevated },
  previewFooter: { padding: 14, gap: 10, borderTopColor: c.border, borderTopWidth: 1 },
  previewFootnote: { color: c.secondary, fontSize: 12, textAlign: 'center' },
});
