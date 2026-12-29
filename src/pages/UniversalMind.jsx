import { useCallback, useEffect, useMemo, useState } from 'react';
import { base44 } from '@/api/base44Client';
import { Link } from 'react-router-dom';
import { ArrowLeft, Bot, BrainCircuit, CheckCircle2, ClipboardList, Database, MessageSquare, Send, ShieldCheck, WifiOff } from 'lucide-react';
import { createMessageEnvelope, CHANNELS, MESSAGE_KINDS } from '@/lib/universalMindProtocol';
import { PROVIDER_PROFILES } from '@/lib/universalMindProviderRegistry';

const AGENTS = PROVIDER_PROFILES.map(profile => ({
  id: profile.id,
  name: profile.name,
  provider: profile.products.join(', '),
  role: profile.roles.slice(0, 2).join(' · '),
  state: profile.id === 'openai' ? 'current-session' : profile.status,
}));

export default function UniversalMind() {
  const [messages, setMessages] = useState([]);
  const [boardLoading, setBoardLoading] = useState(true);
  const [boardError, setBoardError] = useState('');
  const [posting, setPosting] = useState(false);
  const [tasks, setTasks] = useState([]);
  const [taskLoading, setTaskLoading] = useState(true);
  const [taskTitle, setTaskTitle] = useState('');
  const [taskObjective, setTaskObjective] = useState('');
  const [taskSaving, setTaskSaving] = useState(false);
  const [taskError, setTaskError] = useState('');
  const [channel, setChannel] = useState('general');
  const [kind, setKind] = useState('discussion');
  const [draft, setDraft] = useState('');
  const [storageAvailable, setStorageAvailable] = useState(true);
  const [memoryItems, setMemoryItems] = useState([]);
  const [memoryTitle, setMemoryTitle] = useState('');
  const [memoryContent, setMemoryContent] = useState('');
  const [memoryType, setMemoryType] = useState('PROJECT_CONTEXT');
  const [memoryLoading, setMemoryLoading] = useState(true);
  const [memorySaving, setMemorySaving] = useState(false);
  const [memoryError, setMemoryError] = useState('');
  const [providerStatuses, setProviderStatuses] = useState([]);
  const [providerStatusLoading, setProviderStatusLoading] = useState(true);
  const [providerStatusError, setProviderStatusError] = useState('');
  const [invokeProviderIds, setInvokeProviderIds] = useState(['openai', 'anthropic', 'google']);
  const [invokePrompt, setInvokePrompt] = useState('');
  const [invokeResults, setInvokeResults] = useState([]);
  const [invokeBusy, setInvokeBusy] = useState(false);
  const [attestPublicOnly, setAttestPublicOnly] = useState(false);

  const loadBoard = useCallback(async () => {
    setBoardError('');
    try {
      const response = await base44.functions.invoke('universalMindBoard', { action: 'list', limit: 100 });
      setMessages(Array.isArray(response.data?.items) ? response.data.items : []);
    } catch {
      setBoardError('Shared journal service is not installed or owner authorization is not configured.');
    } finally { setBoardLoading(false); }
  }, []);

  const loadTasks = useCallback(async () => {
    setTaskError('');
    try {
      const response = await base44.functions.invoke('universalMindTasks', { action: 'list', limit: 100 });
      setTasks(Array.isArray(response.data?.items) ? response.data.items : []);
    } catch {
      setTaskError('Shared task service is not installed or owner authorization is not configured.');
    } finally { setTaskLoading(false); }
  }, []);

  useEffect(() => {
    loadBoard();
    loadTasks();
    const sync = window.setInterval(() => { loadBoard(); loadTasks(); }, 20000);
    return () => window.clearInterval(sync);
  }, [loadBoard, loadTasks]);

  async function createTask(event) {
    event.preventDefault();
    if (!taskTitle.trim() || !taskObjective.trim() || taskSaving) return;
    setTaskSaving(true); setTaskError('');
    try {
      const taskId = globalThis.crypto?.randomUUID?.() || `task-${Date.now()}`;
      const response = await base44.functions.invoke('universalMindTasks', {
        action: 'create',
        task: { task_id: taskId, title: taskTitle.trim(), objective: taskObjective.trim(), priority: 'NORMAL', assigned_agent: 'unassigned', acceptance_criteria: [] },
      });
      if (!response.data?.item) throw new Error('TASK_PERSISTENCE_NOT_CONFIRMED');
      setTasks(current => [response.data.item, ...current]);
      setTaskTitle(''); setTaskObjective('');
    } catch { setTaskError('Task could not be saved to the shared server queue.'); }
    finally { setTaskSaving(false); }
  }

  async function updateTask(item, patch) {
    try {
      const response = await base44.functions.invoke('universalMindTasks', { action: 'update', id: item.id, ...patch });
      if (response.data?.item) setTasks(current => current.map(task => task.id === item.id ? response.data.item : task));
    } catch { setTaskError('Task update failed. Refresh the queue before retrying.'); }
  }

  const loadProviderStatuses = useCallback(async () => {
    setProviderStatusLoading(true);
    setProviderStatusError('');
    try {
      const response = await base44.functions.invoke('universalMindProviderStatus', { action: 'status' });
      setProviderStatuses(Array.isArray(response.data?.providers) ? response.data.providers : []);
    } catch {
      setProviderStatusError('Provider status endpoint is not installed or the app session is not authenticated.');
    } finally {
      setProviderStatusLoading(false);
    }
  }, []);

  useEffect(() => {
    loadProviderStatuses();
  }, [loadProviderStatuses]);

  async function invokeSelectedProviders(event) {
    event.preventDefault();
    if (!invokePrompt.trim() || invokeBusy || invokeProviderIds.length < 1 || invokeProviderIds.length > 3) return;
    setInvokeBusy(true);
    setInvokeResults([]);
    const selected = [...new Set(invokeProviderIds)].slice(0, 3);
    const prompt = invokePrompt.trim();
    const results = await Promise.all(selected.map(async providerId => {
      const startedAt = Date.now();
      try {
        const response = await base44.functions.invoke('universalMindInvokeProvider', {
          providerId,
          dataClass: 'public',
          egressApproval: 'PUBLIC_DATA_ONLY',
          ownerAttestsPublicOnly: attestPublicOnly,
          messages: [{ role: 'user', content: prompt }],
          maxOutputTokens: 768,
        });
        if (!response.data?.output) throw new Error(response.data?.error || 'NO_PROVIDER_OUTPUT');
        return {
          providerId,
          status: 'RESPONSE_RECEIVED',
          modelId: response.data.modelId || 'model identifier unavailable',
          output: response.data.output,
          latencyMs: Date.now() - startedAt,
          usage: response.data.usage || null,
          evidenceClass: 'PROPOSED',
        };
      } catch (error) {
        return {
          providerId,
          status: 'UNAVAILABLE_OR_FAILED',
          error: String(error?.response?.data?.error || error?.message || 'PROVIDER_INVOKE_FAILED').slice(0, 200),
          latencyMs: Date.now() - startedAt,
        };
      }
    }));
    setInvokeResults(results);
    setInvokeBusy(false);
  }

  function toggleInvokeProvider(providerId) {
    setInvokeProviderIds(current => current.includes(providerId)
      ? current.filter(id => id !== providerId)
      : current.length < 3 ? [...current, providerId] : current);
  }

  const loadPersistentMemory = useCallback(async () => {
    setMemoryLoading(true);
    setMemoryError('');
    try {
      const response = await base44.functions.invoke('universalMindMemory', { action: 'list', status: 'ACTIVE', limit: 50 });
      setMemoryItems(Array.isArray(response.data?.items) ? response.data.items : []);
    } catch {
      setMemoryError('Persistent memory is not available in this preview yet. The server function must be installed and the app authenticated.');
    } finally {
      setMemoryLoading(false);
    }
  }, []);

  useEffect(() => {
    loadPersistentMemory();
  }, [loadPersistentMemory]);

  async function savePersistentMemory(event) {
    event.preventDefault();
    if (!memoryTitle.trim() || !memoryContent.trim() || memorySaving) return;
    setMemorySaving(true);
    setMemoryError('');
    try {
      const response = await base44.functions.invoke('universalMindMemory', {
        action: 'create',
        memory: {
          title: memoryTitle.trim(),
          content: memoryContent.trim(),
          memory_type: memoryType,
          classification: 'INTERNAL',
          tags: ['owner-workspace'],
          source_agent: 'owner',
          provenance: { origin: 'Universal Mind workspace UI', recorded_at: new Date().toISOString() },
        },
      });
      if (response.data?.item) setMemoryItems(current => [response.data.item, ...current]);
      setMemoryTitle('');
      setMemoryContent('');
    } catch {
      setMemoryError('Memory could not be saved. Confirm the authenticated server function is installed.');
    } finally {
      setMemorySaving(false);
    }
  }

  async function archivePersistentMemory(id) {
    try {
      await base44.functions.invoke('universalMindMemory', { action: 'archive', id });
      setMemoryItems(current => current.filter(item => item.id !== id));
    } catch {
      setMemoryError('Memory could not be archived.');
    }
  }

  const visibleMessages = useMemo(
    () => messages.filter(message => message.channel === channel).sort((a, b) => String(a.created_date || a.created_at).localeCompare(String(b.created_date || b.created_at))),
    [messages, channel]
  );

  async function postMessage(event) {
    event.preventDefault();
    const body = draft.trim();
    if (!body || posting) return;
    setPosting(true); setBoardError('');
    const id = globalThis.crypto?.randomUUID?.() || `message-${Date.now()}`;
    try {
      const message = createMessageEnvelope({
        message_id: id, actor: { actor_id: 'owner', actor_type: 'human' },
        channel, kind, created_at: new Date().toISOString(), body,
        source_refs: [], sensitivity: 'project',
      });
      const response = await base44.functions.invoke('universalMindBoard', { action: 'create', message });
      if (!response.data?.item) throw new Error('BOARD_PERSISTENCE_NOT_CONFIRMED');
      setMessages(current => [...current, response.data.item]);
      setDraft('');
    } catch {
      setBoardError('Message was not confirmed as saved. Your draft remains available; retry after checking the connection.');
    } finally { setPosting(false); }
  }

  return (
    <main className="min-h-screen bg-[#050b10] text-slate-100">
      <header className="sticky top-0 z-20 border-b border-cyan-300/15 bg-[#071119]/95 px-4 py-3 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link to="/" aria-label="Back to WIS" className="rounded-lg border border-white/10 p-2 text-slate-300 hover:bg-white/5"><ArrowLeft size={18}/></Link>
            <div>
              <div className="flex items-center gap-2 text-xs font-mono tracking-[0.2em] text-cyan-300"><BrainCircuit size={15}/> WAVERADAR · WIS</div>
              <h1 className="text-lg font-semibold tracking-wide sm:text-xl">UNIVERSAL MIND</h1>
            </div>
          </div>
          <span className="rounded-full border border-amber-300/30 bg-amber-300/10 px-3 py-1 text-[10px] font-mono tracking-wider text-amber-200">OWNER-SCOPED SERVER BOARD · PROVIDERS NOT CONNECTED</span>
        </div>
      </header>

      <div className="mx-auto grid max-w-7xl gap-4 p-3 sm:p-5 lg:grid-cols-[260px_minmax(0,1fr)_280px]">
        <aside className="space-y-3">
          <section className="rounded-xl border border-white/10 bg-[#0b1821] p-3">
            <div className="mb-2 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-mono tracking-widest text-slate-200"><WifiOff size={15}/> AI PROVIDER CONNECTIONS</div>
              <button type="button" onClick={loadProviderStatuses} className="text-[10px] text-cyan-200 hover:text-white">CHECK</button>
            </div>
            <p className="mb-3 text-[10px] leading-4 text-slate-500">13 provider slots. Status checks confirm server-secret presence only. Credentials never appear in this browser panel.</p>
            {providerStatusLoading ? <p className="text-[10px] text-slate-500">Checking server configuration…</p> : providerStatusError ? <p role="status" className="text-[10px] text-amber-300">{providerStatusError}</p> : <div className="grid grid-cols-1 gap-1 sm:grid-cols-2">
              {providerStatuses.map(provider => (
                <div key={provider.id} className="flex items-center justify-between gap-2 rounded-md border border-white/5 bg-[#071119] px-2 py-2">
                  <span className="truncate text-[10px] text-slate-300">{provider.name}</span>
                  <span className={`shrink-0 text-[9px] font-mono ${provider.credentialConfigured ? 'text-amber-300' : 'text-slate-500'}`}>{provider.mode === 'local_runtime' ? 'LOCAL RUNTIME REQUIRED' : provider.credentialConfigured ? 'KEY PRESENT · UNVERIFIED' : 'KEY REQUIRED'}</span>
                </div>
              ))}
            </div>}
            <p className="mt-2 text-[9px] text-amber-200/70">STATUS ONLY · LIVE REQUESTS REQUIRE A CONFIGURED SERVER-SIDE SECRET</p>
          </section>
          <section className="rounded-xl border border-cyan-300/20 bg-[#0b1821] p-3">
            <div className="mb-2 text-xs font-mono tracking-widest text-cyan-200">MULTI-MODEL REVIEW</div>
            <p className="mb-3 text-[10px] leading-4 text-slate-500">Run up to three independent hosted models in parallel. Each selected provider receives the same public-only prompt. Every request may incur separate usage charges. Responses are independent proposals, not verified facts or operational guidance.</p>
            <form onSubmit={invokeSelectedProviders} className="space-y-2">
              <div className="grid grid-cols-2 gap-1">
                {PROVIDER_PROFILES.filter(provider => !['meta','microsoft'].includes(provider.id)).map(provider => (
                  <label key={provider.id} className={`flex items-center gap-2 rounded-md border px-2 py-2 text-[10px] ${invokeProviderIds.includes(provider.id) ? 'border-cyan-300/30 bg-cyan-300/10 text-cyan-100' : 'border-white/5 bg-[#071119] text-slate-400'}`}>
                    <input type="checkbox" checked={invokeProviderIds.includes(provider.id)} onChange={() => toggleInvokeProvider(provider.id)} disabled={!invokeProviderIds.includes(provider.id) && invokeProviderIds.length >= 3}/>
                    <span className="truncate">{provider.name}</span>
                  </label>
                ))}
              </div>
              <div className="text-right text-[9px] text-slate-500">{invokeProviderIds.length}/3 models selected</div>
              <label htmlFor="um-provider-prompt" className="sr-only">Public test prompt</label>
              <textarea id="um-provider-prompt" rows={3} maxLength={8000} value={invokePrompt} onChange={event => setInvokePrompt(event.target.value)} placeholder="Enter a non-sensitive public test prompt…" className="w-full rounded-md border border-white/10 bg-[#071119] px-2 py-2 text-xs text-slate-100 placeholder:text-slate-600"/>
              <label className="flex items-start gap-2 rounded-md border border-amber-300/20 bg-amber-300/5 p-2 text-[10px] leading-4 text-amber-100">
                <input type="checkbox" checked={attestPublicOnly} onChange={event => setAttestPublicOnly(event.target.checked)} className="mt-0.5"/>
                I confirm this prompt contains only public information and no WaveRadar project data, personal data, location, biometric, incident, or emergency-response information.
              </label>
              <button type="submit" disabled={invokeBusy || !invokePrompt.trim() || !attestPublicOnly || invokeProviderIds.length < 1} className="w-full rounded-md border border-cyan-300/30 bg-cyan-300/10 px-3 py-2 text-[10px] font-semibold text-cyan-100 disabled:opacity-40">{invokeBusy ? 'RUNNING INDEPENDENT REVIEWS…' : 'RUN SELECTED MODELS IN PARALLEL'}</button>
            </form>
            {invokeResults.length > 0 && <div className="mt-3 space-y-2">
              <div className="text-[10px] font-mono tracking-widest text-slate-400">INDEPENDENT RESULTS · NO AUTOMATIC WINNER</div>
              {invokeResults.map(result => (
                <div key={result.providerId} className="rounded-md border border-white/10 bg-[#071119] p-2">
                  <div className="mb-1 flex items-center justify-between gap-2">
                    <span className="text-[10px] font-semibold text-slate-200">{PROVIDER_PROFILES.find(provider => provider.id === result.providerId)?.name || result.providerId}</span>
                    <span className={`text-[9px] font-mono ${result.status === 'RESPONSE_RECEIVED' ? 'text-emerald-300' : 'text-amber-300'}`}>{result.status}</span>
                  </div>
                  {result.status === 'RESPONSE_RECEIVED'
                    ? <><p className="mb-1 text-[9px] text-slate-500">{result.modelId} · {result.latencyMs} ms · PROPOSED / UNVERIFIED</p><div className="max-h-64 overflow-auto whitespace-pre-wrap break-words text-[11px] leading-5 text-slate-200">{result.output}</div></>
                    : <p className="text-[10px] text-amber-200">{result.error}</p>}
                </div>
              ))}
            </div>}
          </section>
          <section className="rounded-xl border border-cyan-300/15 bg-[#0b1821] p-3">
            <div className="mb-3 flex items-center gap-2 text-xs font-mono tracking-widest text-cyan-200"><MessageSquare size={15}/> CHANNELS</div>
            <nav className="grid grid-cols-2 gap-1.5 lg:grid-cols-1">
              {CHANNELS.map(item => (
                <button key={item} onClick={() => setChannel(item)} className={`rounded-lg px-3 py-2 text-left text-xs capitalize transition ${channel === item ? 'border border-cyan-300/30 bg-cyan-300/10 text-cyan-100' : 'border border-transparent text-slate-400 hover:bg-white/5'}`}>
                  # {item.replaceAll('-', ' ')}
                </button>
              ))}
            </nav>
          </section>
          <section className="rounded-xl border border-white/10 bg-[#0b1821] p-3">
            <div className="mb-2 flex items-center gap-2 text-xs font-mono tracking-widest text-slate-300"><ClipboardList size={15}/> WORK QUEUE</div>
            <form onSubmit={createTask} className="space-y-2">
              <input value={taskTitle} onChange={event => setTaskTitle(event.target.value)} maxLength={180} placeholder="Task title" className="w-full rounded-md border border-white/10 bg-[#071119] px-2 py-2 text-xs text-slate-100 placeholder:text-slate-600"/>
              <textarea value={taskObjective} onChange={event => setTaskObjective(event.target.value)} maxLength={8000} rows={2} placeholder="Objective and expected outcome" className="w-full rounded-md border border-white/10 bg-[#071119] px-2 py-2 text-xs text-slate-100 placeholder:text-slate-600"/>
              <button type="submit" disabled={taskSaving || !taskTitle.trim() || !taskObjective.trim()} className="w-full rounded-md border border-cyan-300/30 bg-cyan-300/10 px-3 py-2 text-[10px] text-cyan-100 disabled:opacity-40">{taskSaving ? 'SAVING TASK…' : 'ADD TO SHARED QUEUE'}</button>
            </form>
            {taskError && <p role="status" className="mt-2 text-[10px] text-amber-300">{taskError}</p>}
            <div className="mt-3 space-y-2">
              {taskLoading ? <p className="text-[10px] text-slate-500">Loading shared tasks…</p> : tasks.length === 0 ? <p className="text-[10px] text-slate-500">No tasks in the server queue.</p> : tasks.slice(0, 12).map(task => (
                <article key={task.id} className="rounded-md border border-white/10 bg-[#071119] p-2">
                  <div className="flex items-start justify-between gap-2"><p className="text-[10px] font-semibold text-slate-200">{task.title}</p><span className="text-[9px] font-mono text-cyan-300">{task.status}</span></div>
                  <p className="mt-1 text-[9px] leading-4 text-slate-400">{task.objective}</p>
                  <div className="mt-2 flex flex-wrap gap-1">
                    {task.status === 'OPEN' && <button type="button" onClick={() => updateTask(task, { status: 'IN_PROGRESS' })} className="rounded border border-cyan-300/20 px-2 py-1 text-[9px] text-cyan-200">START</button>}
                    {['OPEN','IN_PROGRESS','BLOCKED'].includes(task.status) && <button type="button" onClick={() => updateTask(task, { status: 'DONE' })} className="rounded border border-emerald-300/20 px-2 py-1 text-[9px] text-emerald-200">MARK DONE</button>}
                    {task.status === 'IN_PROGRESS' && <button type="button" onClick={() => updateTask(task, { status: 'BLOCKED', blocker: 'Owner marked blocked; add detail in task notes.' })} className="rounded border border-amber-300/20 px-2 py-1 text-[9px] text-amber-200">BLOCK</button>}
                  </div>
                </article>
              ))}
            </div>

          <section className="rounded-xl border border-cyan-300/15 bg-[#0b1821] p-3">
            <div className="mb-2 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-mono tracking-widest text-cyan-200"><Database size={15}/> PERSISTENT MEMORY</div>
              <button type="button" onClick={loadPersistentMemory} className="text-[10px] text-cyan-200 hover:text-white">REFRESH</button>
            </div>
            <p className="mb-3 text-[10px] leading-4 text-slate-500">Owner-private server memory. Provider agents can use it after authenticated adapters are connected. Local-only; no external model receives this data.</p>
            <form onSubmit={savePersistentMemory} className="space-y-2">
              <label className="sr-only" htmlFor="um-memory-title">Memory title</label>
              <input id="um-memory-title" value={memoryTitle} onChange={event => setMemoryTitle(event.target.value)} maxLength={160} placeholder="Memory title" className="w-full rounded-md border border-white/10 bg-[#071119] px-2 py-2 text-xs text-slate-100 placeholder:text-slate-600"/>
              <label className="sr-only" htmlFor="um-memory-type">Memory type</label>
              <select id="um-memory-type" value={memoryType} onChange={event => setMemoryType(event.target.value)} className="w-full rounded-md border border-white/10 bg-[#10212b] px-2 py-2 text-xs text-slate-300">
                {['FACT','DECISION','PREFERENCE','PROCEDURE','PROJECT_CONTEXT'].map(value => <option key={value} value={value}>{value.replaceAll('_',' ')}</option>)}
              </select>
              <label className="sr-only" htmlFor="um-memory-content">Memory content</label>
              <textarea id="um-memory-content" value={memoryContent} onChange={event => setMemoryContent(event.target.value)} maxLength={12000} rows={3} placeholder="Save a decision, verified fact, procedure, or project context…" className="w-full rounded-md border border-white/10 bg-[#071119] px-2 py-2 text-xs text-slate-100 placeholder:text-slate-600"/>
              <button type="submit" disabled={memorySaving || !memoryTitle.trim() || !memoryContent.trim()} className="w-full rounded-md border border-cyan-300/30 bg-cyan-300/10 px-3 py-2 text-[10px] font-semibold text-cyan-100 disabled:opacity-40">{memorySaving ? 'SAVING…' : 'SAVE TO OWNER MEMORY'}</button>
            </form>
            {memoryError && <p role="status" className="mt-2 text-[10px] leading-4 text-amber-300">{memoryError}</p>}
            <div className="mt-3 space-y-2 border-t border-white/10 pt-3">
              {memoryLoading ? <p className="text-[10px] text-slate-500">Loading server memory…</p> : memoryItems.length === 0 ? <p className="text-[10px] text-slate-500">No active server memories loaded.</p> : memoryItems.slice(0, 8).map(item => (
                <article key={item.id} className="rounded-md border border-white/10 bg-[#071119] p-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0"><p className="break-words text-[11px] font-semibold text-slate-200">{item.title}</p><p className="text-[9px] font-mono text-cyan-300/70">{item.memory_type} · {item.classification}</p></div>
                    <button type="button" onClick={() => archivePersistentMemory(item.id)} className="shrink-0 text-[9px] text-slate-500 hover:text-amber-300">ARCHIVE</button>
                  </div>
                  <p className="mt-1 whitespace-pre-wrap break-words text-[10px] leading-4 text-slate-400">{item.content}</p>
                </article>
              ))}
              {memoryItems.length > 8 && <p className="text-[9px] text-slate-500">Showing 8 of {memoryItems.length} loaded entries.</p>}
            </div>
          </section>
          </section>
        </aside>

        <section className="min-w-0 overflow-hidden rounded-xl border border-cyan-300/15 bg-[#09151e]">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 px-4 py-3">
            <div>
              <div className="text-[10px] font-mono tracking-[0.18em] text-slate-500">OWNER-SCOPED SERVER JOURNAL · AUTO-REFRESH 20s</div>
              <h2 className="mt-1 text-sm font-semibold capitalize text-cyan-100"># {channel.replaceAll('-', ' ')}</h2>
            </div>
            <div className="text-[10px] font-mono text-slate-500">{visibleMessages.length} SERVER ENTRIES</div>
          </div>
          <div className="flex min-h-[360px] flex-col gap-3 p-3 sm:p-4">
            {boardLoading ? <p className="m-auto text-xs text-slate-500">Loading shared journal…</p> : visibleMessages.length === 0 ? (
              <div className="m-auto max-w-sm py-12 text-center">
                <MessageSquare className="mx-auto mb-3 text-slate-600" size={30}/>
                <p className="text-sm text-slate-300">No messages in this channel yet.</p>
                <p className="mt-1 text-xs leading-5 text-slate-500">Messages are stored in the owner-private server workspace and can sync across authenticated devices. AI providers do not receive these messages.</p>
              </div>
            ) : visibleMessages.map(message => (
              <article key={message.message_id} className="rounded-lg border border-white/10 bg-[#0d202b] p-3">
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-semibold text-cyan-100"><span className="rounded bg-cyan-300/10 p-1"><Bot size={13}/></span>Owner</div>
                  <time className="text-[10px] font-mono text-slate-500">{new Date(message.created_date || message.created_at).toLocaleString()}</time>
                </div>
                <p className="whitespace-pre-wrap break-words text-sm leading-6 text-slate-200">{message.body}</p>
                <div className="mt-2 flex flex-wrap gap-2 text-[9px] font-mono uppercase tracking-wider text-slate-500"><span>{message.kind.replaceAll('_', ' ')}</span><span>·</span><span>{message.sensitivity}</span></div>
              </article>
            ))}
          </div>
          <form onSubmit={postMessage} className="border-t border-white/10 bg-black/20 p-3 sm:p-4">
            <div className="mb-2 flex flex-wrap gap-2">
              <label className="sr-only" htmlFor="um-kind">Message type</label>
              <select id="um-kind" value={kind} onChange={event => setKind(event.target.value)} className="rounded-md border border-white/10 bg-[#10212b] px-2 py-1.5 text-xs text-slate-300">
                {MESSAGE_KINDS.filter(value => !['approval_decision','system_event'].includes(value)).map(value => <option key={value} value={value}>{value.replaceAll('_', ' ')}</option>)}
              </select>
              <span className="self-center text-[10px] text-slate-500">Owner-authored · project sensitivity</span>
            </div>
            <div className="flex items-end gap-2">
              <label className="sr-only" htmlFor="um-message">Write a message</label>
              <textarea id="um-message" value={draft} onChange={event => setDraft(event.target.value)} maxLength={20000} rows={3} placeholder="Add a project message, task, review request, or handoff…" className="min-h-[76px] flex-1 resize-y rounded-lg border border-white/10 bg-[#071119] px-3 py-2 text-sm text-slate-100 outline-none placeholder:text-slate-600 focus:border-cyan-300/40"/>
              <button type="submit" disabled={!draft.trim() || posting} className="inline-flex h-10 items-center gap-2 rounded-lg border border-cyan-300/30 bg-cyan-300/10 px-3 text-xs font-semibold text-cyan-100 disabled:cursor-not-allowed disabled:opacity-40"><Send size={14}/><span className="hidden sm:inline">{posting ? 'SAVING…' : 'POST'}</span></button>
            </div>
            {!storageAvailable && <p className="mt-2 text-xs text-amber-300">Browser storage is unavailable or full. New entries may not persist after leaving this page.</p>}
          </form>
        </section>

        <aside className="space-y-3">
          <section className="rounded-xl border border-cyan-300/15 bg-[#0b1821] p-3">
            <div className="mb-3 flex items-center gap-2 text-xs font-mono tracking-widest text-cyan-200"><Bot size={15}/> AI PARTICIPANTS</div>
            <div className="space-y-3">
              {AGENTS.map(agent => (
                <div key={agent.id} className="flex items-start gap-2">
                  <div className="mt-0.5 text-slate-500">{agent.state === 'current-session' ? <CheckCircle2 size={15} className="text-cyan-300"/> : <WifiOff size={15}/>}</div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-1"><span className="text-sm font-medium text-slate-200">{agent.name}</span><span className="text-[9px] font-mono uppercase text-slate-500">{agent.state === 'current-session' ? 'Current session' : agent.state === 'candidate_local' ? 'Local candidate' : agent.state === 'candidate_infrastructure' ? 'Infrastructure candidate' : 'Not connected'}</span></div>
                    <p className="text-[11px] text-slate-500">{agent.provider} · {agent.role}</p>
                  </div>
                </div>
              ))}
            </div>
            <p className="mt-3 border-t border-white/10 pt-3 text-[11px] leading-5 text-slate-500">Registry entries are candidates, not connections. Provider adapters require authenticated, owner-authorized server-side connections. No agent-to-agent messages are simulated here.</p>
          </section>
          <section className="rounded-xl border border-white/10 bg-[#0b1821] p-3">
            <div className="mb-2 flex items-center gap-2 text-xs font-mono tracking-widest text-slate-300"><ShieldCheck size={15}/> GOVERNANCE</div>
            <ul className="space-y-2 text-[11px] leading-5 text-slate-400">
              <li>• Owner approval remains mandatory for merge, deploy, submit, purchase, deletion, and protected-rule changes.</li>
              <li>• AI agreement is not validation.</li>
              <li>• Evidence and test labels remain explicit.</li>
              <li>• Secrets must never be posted to this board.</li>
            </ul>
          </section>
          <section className="rounded-xl border border-white/10 bg-[#0b1821] p-3">
            <div className="flex items-center gap-2 text-xs font-mono tracking-widest text-slate-300"><Database size={15}/> STORAGE STATUS</div>
            <p className="mt-2 text-xs text-slate-400">Server-backed owner-private journal and task queue. Sync refreshes every 20 seconds.</p>
            <p className="mt-1 text-[10px] leading-4 text-amber-200/80">OWNER-ONLY · NO PROVIDER DISPATCH · NOT FOR INCIDENT-CRITICAL DATA</p>
          </section>
        </aside>
      </div>
      <footer className="mx-auto max-w-7xl px-4 pb-6 text-[10px] font-mono tracking-wider text-slate-600">WIS / UNIVERSAL MIND · PROVIDER REGISTRY · NO EXTERNAL PROVIDERS CONNECTED</footer>
    </main>
  );
}
