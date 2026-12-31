import { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Pause, Play, Square, Timer } from 'lucide-react-native';
import { api, authenticated, errorMessage } from './api';
import { colors as c } from './theme';
import { Body, Button, Card, ErrorText, Eyebrow, Loading, Screen, Title } from './ui';

type Mode = { name: string; minutes: number; server: 'POMODORO' | 'DEEP_45' | 'DEEP_60' };
const MODES: Mode[] = [{ name: 'Pomodoro', minutes: 25, server: 'POMODORO' }, { name: 'Deep Focus 45', minutes: 45, server: 'DEEP_45' }, { name: 'Deep Focus 60', minutes: 60, server: 'DEEP_60' }];
type Quality = 'GOOD' | 'OKAY' | 'POOR';
type FocusLog = { id: string; subject: string; actualDuration: number; createdAt: string };

export default function FocusScreen({ onUpgrade }: { onUpgrade: () => void }) {
  const [mode, setMode] = useState(MODES[0]);
  const [subject, setSubject] = useState('General study');
  const [task, setTask] = useState<'LEARN' | 'REVISE' | 'PRACTICE' | 'TEST'>('LEARN');
  const [phase, setPhase] = useState<'setup' | 'running' | 'rating' | 'saved'>('setup');
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [elapsedBefore, setElapsedBefore] = useState(0);
  const [seconds, setSeconds] = useState(0);
  const [quality, setQuality] = useState<Quality>('GOOD');
  const [history, setHistory] = useState<FocusLog[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const load = useCallback(async () => { try { setHistory(await authenticated(() => api.focus.getRecentSessions.query({ limit: 5 })) as FocusLog[]); } catch (reason) { setError(errorMessage(reason)); } }, []);
  useEffect(() => { void load(); }, [load]);
  useEffect(() => {
    if (phase !== 'running' || startedAt === null) return;
    const tick = () => setSeconds(elapsedBefore + Math.floor((Date.now() - startedAt) / 1000));
    tick(); const id = setInterval(tick, 1000); return () => clearInterval(id);
  }, [phase, startedAt, elapsedBefore]);
  const remaining = Math.max(0, mode.minutes * 60 - seconds);
  const clock = `${Math.floor(remaining / 60).toString().padStart(2, '0')}:${(remaining % 60).toString().padStart(2, '0')}`;
  function begin() { setSeconds(0); setElapsedBefore(0); setStartedAt(Date.now()); setPhase('running'); setError(''); }
  function pause() { if (startedAt !== null) { const elapsed = elapsedBefore + Math.floor((Date.now() - startedAt) / 1000); setElapsedBefore(elapsed); setSeconds(elapsed); setStartedAt(null); } else setStartedAt(Date.now()); }
  function finish() { if (startedAt !== null) setSeconds(elapsedBefore + Math.floor((Date.now() - startedAt) / 1000)); setStartedAt(null); setPhase('rating'); }
  async function save() {
    setBusy(true); setError('');
    try {
      await authenticated(() => api.focus.logSession.mutate({ subject: subject.trim() || 'General study', taskType: task, mode: mode.server, plannedDuration: mode.minutes, actualDuration: Math.floor(seconds / 60), completionStatus: seconds >= mode.minutes * 60 ? 'COMPLETED' : 'PARTIAL', quality, totalPlannedMinutes: mode.minutes, focusStyle: mode.name, blocksPlanned: 1, blocksCompleted: seconds >= mode.minutes * 60 ? 1 : 0 }));
      setPhase('saved'); void load();
    } catch (reason) { const message = errorMessage(reason); setError(message); if (/upgrade|limit|preview|requires/i.test(message)) onUpgrade(); }
    finally { setBusy(false); }
  }
  return <Screen><Eyebrow>FOCUS MODE</Eyebrow><Title subtitle="Make the next minutes count.">Find your flow.</Title><ErrorText message={error} />
    {phase === 'setup' && <>
      <Card style={s.timerCard}><Timer color={c.cyan} size={31} /><Text style={s.clock}>{mode.minutes}:00</Text><Text style={s.timerHint}>minutes of focused work</Text></Card>
      <Text style={s.heading}>Choose your session</Text><View style={s.modeRow}>{MODES.map(item => <Pressable key={item.name} accessibilityRole="button" onPress={() => setMode(item)} style={[s.mode, item.name === mode.name && s.activeMode]}><Text style={[s.modeText, item.name === mode.name && { color: c.cyan }]}>{item.name}</Text><Text style={s.modeMins}>{item.minutes} min</Text></Pressable>)}</View>
      <Text style={s.label}>What are you studying?</Text><TextInput value={subject} onChangeText={setSubject} style={s.input} placeholderTextColor={c.muted} placeholder="Subject or topic" />
      <Text style={s.label}>Session type</Text><View style={s.taskRow}>{(['LEARN', 'REVISE', 'PRACTICE', 'TEST'] as const).map(item => <Pressable key={item} accessibilityRole="button" onPress={() => setTask(item)} style={[s.task, task === item && s.activeTask]}><Text style={[s.taskText, task === item && { color: c.cyan }]}>{item}</Text></Pressable>)}</View>
      <Button label="Start focus session" icon={Play} onPress={begin} style={{ marginTop: 25 }} />
      {!!history.length && <><Text style={s.heading}>Recent sessions</Text><Card>{history.map(item => <View key={item.id} style={s.historyRow}><Text style={s.historySubject}>{item.subject}</Text><Text style={s.historyTime}>{item.actualDuration} min</Text></View>)}</Card></>}
    </>}
    {phase === 'running' && <><Card style={s.runningCard}><Text style={s.sessionLabel}>{mode.name.toUpperCase()}</Text><Text style={s.runningClock}>{clock}</Text><Text style={s.timerHint}>{subject}</Text></Card><View style={s.controls}><Button label={startedAt === null ? 'Resume' : 'Pause'} icon={startedAt === null ? Play : Pause} onPress={pause} variant="secondary" style={{ flex: 1 }} /><Button label="Finish" icon={Square} onPress={finish} style={{ flex: 1 }} /></View><Body>Time continues accurately if you switch apps or lock your phone. Finish to save your session.</Body></>}
    {phase === 'rating' && <><Card style={s.timerCard}><Text style={s.sessionLabel}>SESSION COMPLETE</Text><Text style={s.clock}>{Math.floor(seconds / 60)} min</Text><Text style={s.timerHint}>of focused study</Text></Card><Text style={s.heading}>How did it feel?</Text><View style={s.taskRow}>{(['GOOD', 'OKAY', 'POOR'] as const).map(item => <Pressable key={item} accessibilityRole="button" onPress={() => setQuality(item)} style={[s.task, quality === item && s.activeTask]}><Text style={[s.taskText, quality === item && { color: c.cyan }]}>{item === 'GOOD' ? 'Great' : item === 'OKAY' ? 'Okay' : 'Tough'}</Text></Pressable>)}</View><Button label="Save session" onPress={() => void save()} loading={busy} style={{ marginTop: 25 }} /></>}
    {phase === 'saved' && <><Card style={s.timerCard}><Text style={s.sessionLabel}>SAVED TO YOUR ACTIVITY</Text><Text style={s.clock}>{Math.floor(seconds / 60)} min</Text><Text style={s.timerHint}>One more step forward.</Text></Card><Button label="Start another session" onPress={() => setPhase('setup')} style={{ marginTop: 20 }} /></>}
  </Screen>;
}
const s = StyleSheet.create({
  timerCard: { alignItems: 'center', paddingVertical: 33, backgroundColor: '#10242D', borderColor: 'rgba(0,212,255,0.35)' },
  runningCard: { alignItems: 'center', paddingVertical: 55, backgroundColor: '#10242D', borderColor: 'rgba(0,212,255,0.35)', marginBottom: 16 },
  clock: { color: c.text, fontSize: 58, fontWeight: '800', letterSpacing: -2, marginTop: 10 },
  runningClock: { color: c.text, fontSize: 66, fontWeight: '800', letterSpacing: -2, marginVertical: 20 },
  timerHint: { color: c.secondary, fontSize: 13 }, sessionLabel: { color: c.cyan, fontSize: 11, fontWeight: '800', letterSpacing: 2 },
  heading: { color: c.text, fontSize: 18, fontWeight: '800', marginTop: 26, marginBottom: 12 },
  modeRow: { flexDirection: 'row', gap: 8 }, mode: { flex: 1, minHeight: 72, borderRadius: 13, borderWidth: 1, borderColor: c.border, backgroundColor: c.surface, padding: 9, justifyContent: 'center' },
  activeMode: { borderColor: c.cyan, backgroundColor: c.cyanSoft }, modeText: { color: c.text, fontSize: 12, fontWeight: '800' }, modeMins: { color: c.secondary, fontSize: 11, marginTop: 5 },
  label: { color: c.text, fontSize: 13, fontWeight: '700', marginTop: 22, marginBottom: 9 },
  input: { minHeight: 52, borderRadius: 13, backgroundColor: c.surface, borderColor: c.border, borderWidth: 1, paddingHorizontal: 15, color: c.text, fontSize: 16 },
  taskRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 }, task: { borderRadius: 20, borderColor: c.border, borderWidth: 1, backgroundColor: c.surface, paddingVertical: 10, paddingHorizontal: 14 },
  activeTask: { borderColor: c.cyan, backgroundColor: c.cyanSoft }, taskText: { color: c.secondary, fontSize: 12, fontWeight: '800' },
  controls: { flexDirection: 'row', gap: 10, marginVertical: 19 },
  historyRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 11, borderBottomColor: c.border, borderBottomWidth: 1 },
  historySubject: { color: c.text, fontSize: 14 }, historyTime: { color: c.cyan, fontSize: 13, fontWeight: '800' },
});
