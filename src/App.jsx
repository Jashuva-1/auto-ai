import React, { useState, useEffect, useRef } from 'react';
import {
  Bot,
  Terminal,
  FileText,
  CheckSquare,
  BookOpen,
  Activity,
  Send,
  Shield,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Play,
  RefreshCw,
  GitPullRequest,
  Sparkles,
  ChevronRight,
  Lock,
  Database,
  Code2,
  Clock,
  DollarSign,
  Plus,
  RotateCcw
} from 'lucide-react';
import {
  ROLES,
  MANDATORY_SCENARIOS,
  INITIAL_SANDBOX,
  INITIAL_PRDS,
  INITIAL_TICKETS,
  INITIAL_KNOWLEDGE,
  EVAL_TEST_CASES
} from './data/sandboxData';
import { runAgentTurn } from './engine/agentEngine';

const STORAGE_KEY = 'auto_ai_platform_state_v1';

export default function App() {
  const [activeTab, setActiveTab] = useState('workspace');
  const [currentRoleId, setCurrentRoleId] = useState('ADMIN');
  const currentRole = ROLES[currentRoleId];

  // Persistent Platform State
  const [sandbox, setSandbox] = useState(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      return saved ? JSON.parse(saved).sandbox || INITIAL_SANDBOX : INITIAL_SANDBOX;
    } catch {
      return INITIAL_SANDBOX;
    }
  });

  const [prds, setPrds] = useState(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      return saved ? JSON.parse(saved).prds || INITIAL_PRDS : INITIAL_PRDS;
    } catch {
      return INITIAL_PRDS;
    }
  });

  const [tickets, setTickets] = useState(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      return saved ? JSON.parse(saved).tickets || INITIAL_TICKETS : INITIAL_TICKETS;
    } catch {
      return INITIAL_TICKETS;
    }
  });

  const [knowledge, setKnowledge] = useState(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      return saved ? JSON.parse(saved).knowledge || INITIAL_KNOWLEDGE : INITIAL_KNOWLEDGE;
    } catch {
      return INITIAL_KNOWLEDGE;
    }
  });

  const [pullRequests, setPullRequests] = useState([]);
  const [auditLogs, setAuditLogs] = useState([
    {
      id: 'AUD-1',
      ts: new Date().toLocaleTimeString(),
      actor: 'System',
      action: 'Auto AI workspace initialized with Sandbox & Knowledge Base.',
      latencyMs: 42,
      costUsd: 0
    }
  ]);

  // Conversation Session State
  const [messages, setMessages] = useState([
    {
      id: 'welcome',
      role: 'assistant',
      text: 'Welcome to **Auto AI**. Describe a bug, operational issue, or product request in natural language—or launch one of the 5 mandatory demonstration scenarios below. I will gather missing context, inspect the live Sandbox, classify dynamically, and see the resolution through to closure.',
      ts: new Date().toLocaleTimeString(),
      toolCalls: []
    }
  ]);
  const [input, setInput] = useState('');
  const [isThinking, setIsThinking] = useState(false);
  const [sessionMeta, setSessionMeta] = useState({
    classification: null,
    classificationHistory: [],
    missingInfo: [],
    suggestedReplies: []
  });

  // Sandbox sub-tab
  const [sandboxView, setSandboxView] = useState('logs');
  const [selectedFile, setSelectedFile] = useState('services/collectionsAggregator.js');

  // Knowledge form
  const [newRuleTitle, setNewRuleTitle] = useState('');
  const [newRuleContent, setNewRuleContent] = useState('');

  // Eval state
  const [evalResults, setEvalResults] = useState([]);
  const [isRunningEval, setIsRunningEval] = useState(false);

  const chatEndRef = useRef(null);

  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ sandbox, prds, tickets, knowledge })
      );
    } catch {
      // ignore storage quota errors
    }
  }, [sandbox, prds, tickets, knowledge]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isThinking]);

  const hasPermission = (perm) => currentRole.permissions.includes(perm);

  const addAudit = (actor, action, latencyMs = 0, costUsd = 0) => {
    setAuditLogs((prev) => [
      {
        id: `AUD-${Date.now().toString().slice(-4)}`,
        ts: new Date().toLocaleTimeString(),
        actor,
        action,
        latencyMs,
        costUsd
      },
      ...prev
    ]);
  };

  const handleSend = async (customText) => {
    const text = (customText ?? input).trim();
    if (!text || isThinking) return;

    const userMsg = {
      id: `u-${Date.now()}`,
      role: 'user',
      text,
      ts: new Date().toLocaleTimeString()
    };

    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    if (!customText) setInput('');
    setIsThinking(true);

    try {
      const result = await runAgentTurn({
        userMessage: text,
        conversationHistory: nextHistory,
        sandbox,
        prds,
        knowledge,
        role: currentRole,
        activeSession: sessionMeta
      });

      // Apply sandbox/PRD/ticket/PR updates
      if (result.stateUpdates.sandboxPatch) {
        const fileKey = result.stateUpdates.sandboxPatch;
        setSandbox((prev) => ({
          ...prev,
          sourceFiles: {
            ...prev.sourceFiles,
            [fileKey]: {
              ...prev.sourceFiles[fileKey],
              patched: true
            }
          },
          database: {
            ...prev.database,
            collections_metrics: prev.database.collections_metrics.map((row) => ({
              ...row,
              dashboard_shown_inr: row.ledger_actual_inr,
              variance_inr: 0,
              duplicate_rows: 0
            }))
          },
          testResults: prev.testResults.map((t) =>
            t.id === result.stateUpdates.testRun?.testId
              ? { ...t, status: 'PASSING', error: null, durationMs: 96 }
              : t
          )
        }));
      }

      if (result.stateUpdates.newPr) {
        setPullRequests((prev) => [result.stateUpdates.newPr, ...prev]);
      }

      if (result.stateUpdates.newPrd) {
        setPrds((prev) => [result.stateUpdates.newPrd, ...prev]);
      }

      if (result.stateUpdates.updatedPrdConflict) {
        const conflict = result.stateUpdates.updatedPrdConflict;
        setPrds((prev) =>
          prev.map((p) =>
            p.id === conflict.prdId
              ? { ...p, conflicts: [conflict, ...(p.conflicts || [])] }
              : p
          )
        );
      }

      if (result.stateUpdates.newTicket) {
        setTickets((prev) => [result.stateUpdates.newTicket, ...prev]);
      }

      setSessionMeta({
        classification: result.classification,
        classificationHistory: result.classificationHistory,
        missingInfo: result.missingInfo,
        suggestedReplies: result.suggestedReplies
      });

      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          text: result.assistantReply,
          ts: new Date().toLocaleTimeString(),
          toolCalls: result.toolCalls,
          telemetry: result.telemetry
        }
      ]);

      addAudit(
        'Auto AI',
        `Processed request -> ${result.classification?.type || 'Triaged'} (${result.toolCalls.length} tool calls)`,
        result.telemetry.latencyMs,
        result.telemetry.estimatedCostUsd
      );
    } finally {
      setIsThinking(false);
    }
  };

  const handleResetDemo = () => {
    localStorage.removeItem(STORAGE_KEY);
    setSandbox(INITIAL_SANDBOX);
    setPrds(INITIAL_PRDS);
    setTickets(INITIAL_TICKETS);
    setKnowledge(INITIAL_KNOWLEDGE);
    setPullRequests([]);
    setSessionMeta({
      classification: null,
      classificationHistory: [],
      missingInfo: [],
      suggestedReplies: []
    });
    setMessages([
      {
        id: 'welcome-reset',
        role: 'assistant',
        text: 'Workspace reset to initial clean state. Select any scenario or type a request to begin.',
        ts: new Date().toLocaleTimeString(),
        toolCalls: []
      }
    ]);
    addAudit(currentRole.label, 'Reset Auto AI sandbox and state to factory defaults.');
  };

  const handleApprovePr = (prId) => {
    if (!hasPermission('approve_pr')) {
      alert(`RBAC Blocked: ${currentRole.label} cannot approve/merge Pull Requests. Switch to Tech Lead or Admin.`);
      return;
    }
    setPullRequests((prev) =>
      prev.map((pr) => (pr.id === prId ? { ...pr, status: 'MERGED_BY_HUMAN' } : pr))
    );
    addAudit(currentRole.label, `Approved & merged ${prId} after HITL review.`);
  };

  const handleApprovePrd = (prdId) => {
    if (!hasPermission('approve_prd')) {
      alert(`RBAC Blocked: ${currentRole.label} cannot approve PRDs. Switch to Product Manager or Admin.`);
      return;
    }
    setPrds((prev) =>
      prev.map((p) =>
        p.id === prdId ? { ...p, status: 'APPROVED', approvedBy: currentRole.label } : p
      )
    );
    setTickets((prev) =>
      prev.map((t) =>
        t.prdRef === prdId
          ? {
              ...t,
              status: 'READY_FOR_DEV',
              blockers: [],
              history: [
                ...t.history,
                { ts: new Date().toLocaleTimeString(), actor: currentRole.label, action: `Approved ${prdId}; ticket unblocked.` }
              ]
            }
          : t
      )
    );
    addAudit(currentRole.label, `Approved ${prdId} and unlinked pending engineering blockers.`);
  };

  const handleResolveConflict = (prdId, conflictId, resolution) => {
    if (!hasPermission('resolve_conflict')) {
      alert(`RBAC Blocked: ${currentRole.label} cannot resolve PRD conflicts. Switch to Product Manager or Admin.`);
      return;
    }
    setPrds((prev) =>
      prev.map((p) =>
        p.id === prdId
          ? {
              ...p,
              conflicts: p.conflicts.map((c) =>
                c.id === conflictId ? { ...c, status: 'RESOLVED', resolution } : c
              )
            }
          : p
      )
    );
    addAudit(currentRole.label, `Resolved conflict ${conflictId} on ${prdId}: ${resolution}`);
  };

  const handleTicketAction = (ticketId, actionType) => {
    setTickets((prev) =>
      prev.map((t) => {
        if (t.id !== ticketId) return t;
        const ts = new Date().toLocaleTimeString();
        if (actionType === 'followup') {
          return {
            ...t,
            lastFollowUp: ts,
            history: [...t.history, { ts, actor: 'Auto AI', action: 'Sent automated blocker follow-up to stakeholders.' }]
          };
        }
        if (actionType === 'validate') {
          return {
            ...t,
            status: 'CLOSED_VERIFIED',
            validationStatus: 'VERIFIED',
            history: [...t.history, { ts, actor: currentRole.label, action: 'Validated delivered solution resolves original issue.' }]
          };
        }
        if (actionType === 'reopen') {
          return {
            ...t,
            status: 'REOPENED',
            validationStatus: 'FAILED_VALIDATION',
            history: [...t.history, { ts, actor: currentRole.label, action: 'Reopened ticket: issue recurred in validation.' }]
          };
        }
        return t;
      })
    );
    addAudit(currentRole.label, `Ticket ${ticketId} updated (${actionType}).`);
  };

  const handleAddKnowledge = (e) => {
    e.preventDefault();
    if (!newRuleTitle.trim() || !newRuleContent.trim()) return;
    const entry = {
      id: `KB-0${knowledge.length + 1}`,
      category: 'Human Feedback / Rule',
      title: newRuleTitle.trim(),
      content: newRuleContent.trim(),
      source: `Added by ${currentRole.label}`,
      confidence: 1.0,
      updatedAt: new Date().toISOString().slice(0, 10)
    };
    setKnowledge((prev) => [entry, ...prev]);
    setNewRuleTitle('');
    setNewRuleContent('');
    addAudit(currentRole.label, `Added continuous learning rule ${entry.id}: ${entry.title}`);
  };

  const handleRunEvalSuite = async () => {
    setIsRunningEval(true);
    const results = [];
    for (const tc of EVAL_TEST_CASES) {
      const res = await runAgentTurn({
        userMessage: tc.input,
        conversationHistory: [],
        sandbox: INITIAL_SANDBOX,
        prds: INITIAL_PRDS,
        knowledge,
        role: ROLES.ADMIN,
        activeSession: null
      });
      const actualClass = res.classification?.type || 'Unknown';
      const passed =
        actualClass.toLowerCase().includes(tc.expectedClassification.split(' ')[0].toLowerCase()) &&
        res.toolCalls.length > 0;
      results.push({
        ...tc,
        actualClassification: actualClass,
        toolCallsCount: res.toolCalls.length,
        latencyMs: res.telemetry.latencyMs,
        passed
      });
    }
    setEvalResults(results);
    setIsRunningEval(false);
    addAudit(currentRole.label, `Executed AI Evaluation Suite: ${results.filter(r => r.passed).length}/${results.length} passed.`);
  };

  const totalCost = auditLogs.reduce((acc, a) => acc + (a.costUsd || 0), 0);
  const avgLatency = auditLogs.length
    ? Math.round(auditLogs.reduce((acc, a) => acc + (a.latencyMs || 0), 0) / auditLogs.length)
    : 0;

  const navItems = [
    { id: 'workspace', label: 'Agent Workspace', icon: Bot },
    { id: 'sandbox', label: 'Sandbox Inspector', icon: Terminal },
    { id: 'prds', label: 'PRDs & Conflicts', icon: FileText, badge: prds.reduce((a, p) => a + (p.conflicts?.filter(c => c.status === 'OPEN').length || 0), 0) },
    { id: 'tickets', label: 'Tickets & Follow-ups', icon: CheckSquare, badge: tickets.filter(t => t.status !== 'CLOSED_VERIFIED').length },
    { id: 'knowledge', label: 'Knowledge & Learning', icon: BookOpen },
    { id: 'observability', label: 'Eval & Observability', icon: Activity }
  ];

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col">
      {/* Top Header — Clean Auto AI branding + RBAC Role Selector (No Gemini Connected badge) */}
      <header className="h-14 border-b border-slate-800 bg-slate-900/90 backdrop-blur px-4 flex items-center justify-between sticky top-0 z-30">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-indigo-600 flex items-center justify-center shadow-lg shadow-indigo-600/30">
            <Sparkles className="w-4 h-4 text-white" />
          </div>
          <div>
            <h1 className="text-sm font-bold tracking-tight text-white">Auto AI</h1>
            <p className="text-[11px] text-slate-400">Autonomous Product & Engineering Agent</p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2 bg-slate-800/80 border border-slate-700 rounded-lg px-2.5 py-1">
            <Shield className="w-3.5 h-3.5 text-indigo-400" />
            <span className="text-xs text-slate-400 hidden sm:inline">RBAC Role:</span>
            <select
              value={currentRoleId}
              onChange={(e) => setCurrentRoleId(e.target.value)}
              className="bg-transparent text-xs font-medium text-white focus:outline-none cursor-pointer"
            >
              {Object.values(ROLES).map((r) => (
                <option key={r.id} value={r.id} className="bg-slate-900 text-white">
                  {r.label}
                </option>
              ))}
            </select>
          </div>

          <button
            onClick={handleResetDemo}
            title="Reset Sandbox & Session"
            className="flex items-center gap-1.5 text-xs px-2.5 py-1.5 rounded-lg border border-slate-700 bg-slate-800 hover:bg-slate-700 text-slate-200 transition"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Reset</span>
          </button>
        </div>
      </header>

      <div className="flex-1 flex overflow-hidden">
        {/* Sidebar */}
        <aside className="w-56 border-r border-slate-800 bg-slate-900/50 p-3 flex flex-col gap-1 shrink-0">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setActiveTab(item.id)}
                className={`flex items-center justify-between px-3 py-2 rounded-lg text-xs font-medium transition ${
                  active
                    ? 'bg-indigo-600 text-white shadow-sm'
                    : 'text-slate-300 hover:bg-slate-800/70 hover:text-white'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Icon className="w-4 h-4" />
                  {item.label}
                </span>
                {item.badge > 0 && (
                  <span className={`px-1.5 py-0.5 text-[10px] rounded-full ${active ? 'bg-indigo-500 text-white' : 'bg-amber-500/20 text-amber-300'}`}>
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}

          <div className="mt-auto pt-4 border-t border-slate-800 text-[11px] text-slate-400 space-y-1.5 px-2">
            <div className="font-semibold text-slate-300 flex items-center gap-1.5">
              <Lock className="w-3 h-3 text-indigo-400" />
              Active Permissions
            </div>
            <p className="leading-relaxed">{currentRole.description}</p>
          </div>
        </aside>

        {/* Main Content */}
        <main className="flex-1 overflow-y-auto p-5">
          {/* TAB 1: AGENT WORKSPACE */}
          {activeTab === 'workspace' && (
            <div className="grid grid-cols-1 xl:grid-cols-3 gap-5 h-full">
              {/* Left 2 Columns: Scenarios + Chat */}
              <div className="xl:col-span-2 flex flex-col gap-4">
                {/* 5 Mandatory Scenarios Launcher */}
                <div className="bg-slate-900/70 border border-slate-800 rounded-xl p-3.5">
                  <div className="flex items-center justify-between mb-2.5">
                    <span className="text-xs font-semibold text-slate-300 uppercase tracking-wider">
                      Mandatory Demonstration Scenarios
                    </span>
                    <span className="text-[11px] text-slate-500">Click any scenario to run end-to-end</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-5 gap-2">
                    {MANDATORY_SCENARIOS.map((sc) => (
                      <button
                        key={sc.id}
                        onClick={() => handleSend(sc.prompt)}
                        className="text-left p-2.5 rounded-lg bg-slate-800/70 hover:bg-indigo-600/20 border border-slate-700/80 hover:border-indigo-500/60 transition group"
                      >
                        <div className="text-[10px] font-semibold text-indigo-400 mb-0.5">{sc.badge}</div>
                        <div className="text-xs font-medium text-slate-100 group-hover:text-white leading-snug">
                          {sc.title}
                        </div>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Chat Transcript */}
                <div className="flex-1 bg-slate-900/70 border border-slate-800 rounded-xl flex flex-col min-h-[460px] max-h-[620px]">
                  <div className="flex-1 overflow-y-auto p-4 space-y-4">
                    {messages.map((m) => (
                      <div key={m.id} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                        <div
                          className={`max-w-[88%] rounded-xl px-4 py-3 text-sm leading-relaxed ${
                            m.role === 'user'
                              ? 'bg-indigo-600 text-white'
                              : 'bg-slate-800/90 border border-slate-700/80 text-slate-100'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-4 mb-1 text-[10px] opacity-70">
                            <span className="font-semibold uppercase">
                              {m.role === 'user' ? currentRole.label : 'Auto AI'}
                            </span>
                            <span>{m.ts}</span>
                          </div>

                          <div className="whitespace-pre-wrap">{m.text}</div>

                          {/* Tool Calls Trace */}
                          {m.toolCalls && m.toolCalls.length > 0 && (
                            <div className="mt-3 pt-2.5 border-t border-slate-700/70 space-y-1.5">
                              <div className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
                                Autonomous Tool Executions ({m.toolCalls.length})
                              </div>
                              {m.toolCalls.map((tc) => (
                                <div key={tc.id} className="text-[11px] bg-slate-950/70 border border-slate-800 rounded px-2.5 py-1.5 font-mono flex items-center justify-between">
                                  <span className="text-emerald-400">
                                    {tc.tool}({JSON.stringify(tc.args)})
                                  </span>
                                  <span className="text-slate-500">{tc.latencyMs}ms</span>
                                </div>
                              ))}
                            </div>
                          )}

                          {m.telemetry && (
                            <div className="mt-2 flex items-center gap-3 text-[10px] text-slate-400">
                              <span>Latency: {m.telemetry.latencyMs}ms</span>
                              <span>Tokens: ~{m.telemetry.estimatedTokens}</span>
                              <span>Est. Cost: ${m.telemetry.estimatedCostUsd}</span>
                            </div>
                          )}
                        </div>
                      </div>
                    ))}

                    {isThinking && (
                      <div className="flex items-center gap-2 text-xs text-indigo-400 px-2">
                        <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                        Auto AI is investigating sandbox logs, DB records, and knowledge rules...
                      </div>
                    )}
                    <div ref={chatEndRef} />
                  </div>

                  {/* Quick Suggested Follow-ups */}
                  {sessionMeta.suggestedReplies.length > 0 && (
                    <div className="px-4 py-2 border-t border-slate-800 flex flex-wrap gap-2">
                      {sessionMeta.suggestedReplies.map((sr, i) => (
                        <button
                          key={i}
                          onClick={() => handleSend(sr)}
                          className="text-xs px-3 py-1 rounded-full bg-slate-800 hover:bg-indigo-600/30 border border-slate-700 text-indigo-300 transition flex items-center gap-1"
                        >
                          <ChevronRight className="w-3 h-3" />
                          {sr}
                        </button>
                      ))}
                    </div>
                  )}

                  {/* Input Box */}
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      handleSend();
                    }}
                    className="p-3 border-t border-slate-800 flex gap-2"
                  >
                    <input
                      type="text"
                      value={input}
                      onChange={(e) => setInput(e.target.value)}
                      placeholder="Describe a bug, feature request, or operational issue in natural language..."
                      className="flex-1 bg-slate-950 border border-slate-700 rounded-lg px-3.5 py-2 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500"
                    />
                    <button
                      type="submit"
                      disabled={isThinking || !input.trim()}
                      className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-sm font-medium flex items-center gap-1.5 transition"
                    >
                      <Send className="w-4 h-4" />
                      Send
                    </button>
                  </form>
                </div>
              </div>

              {/* Right Column: Live Classification, Missing Info & HITL PR Gates */}
              <div className="space-y-4">
                {/* Classification Card */}
                <div className="bg-slate-900/70 border border-slate-800 rounded-xl p-4">
                  <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-3">
                    Live Classification & Audit
                  </h2>
                  {sessionMeta.classification ? (
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between">
                        <span className="px-2.5 py-1 rounded-md text-xs font-semibold bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
                          {sessionMeta.classification.type}
                        </span>
                        <span className="text-xs text-emerald-400 font-mono">
                          {Math.round(sessionMeta.classification.confidence * 100)}% conf
                        </span>
                      </div>
                      <p className="text-xs text-slate-300 leading-relaxed">
                        {sessionMeta.classification.rationale}
                      </p>
                      {sessionMeta.classificationHistory.length > 0 && (
                        <div className="pt-2 border-t border-slate-800 space-y-1.5">
                          <div className="text-[10px] uppercase text-slate-500 font-semibold">Reclassification Trail</div>
                          {sessionMeta.classificationHistory.map((h, idx) => (
                            <div key={idx} className="text-[11px] text-slate-400 bg-slate-950/60 p-2 rounded border border-slate-800">
                              <span className="text-slate-500">{h.from}</span> → <span className="text-indigo-300 font-medium">{h.to}</span>
                              <div className="text-[10px] text-slate-500 mt-0.5">{h.reason}</div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  ) : (
                    <p className="text-xs text-slate-500">No active classification yet. Submit a request to inspect dynamic triage.</p>
                  )}
                </div>

                {/* Missing Information Tracker */}
                <div className="bg-slate-900/70 border border-slate-800 rounded-xl p-4">
                  <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2.5">
                    Missing Context Tracker
                  </h2>
                  {sessionMeta.missingInfo.length > 0 ? (
                    <ul className="space-y-1.5">
                      {sessionMeta.missingInfo.map((item, idx) => (
                        <li key={idx} className="text-xs text-amber-300 flex items-start gap-2 bg-amber-500/10 border border-amber-500/20 p-2 rounded-lg">
                          <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <div className="text-xs text-emerald-400 flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Sufficient context collected (or ready for new intake).
                    </div>
                  )}
                </div>

                {/* Human-in-the-Loop Pull Requests */}
                <div className="bg-slate-900/70 border border-slate-800 rounded-xl p-4">
                  <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2.5 flex items-center gap-1.5">
                    <GitPullRequest className="w-3.5 h-3.5 text-indigo-400" />
                    Autonomous Pull Requests (HITL)
                  </h2>
                  {pullRequests.length === 0 ? (
                    <p className="text-xs text-slate-500">No PRs queued. Run Scenario 1 to see autonomous patching + test verification.</p>
                  ) : (
                    <div className="space-y-2.5">
                      {pullRequests.map((pr) => (
                        <div key={pr.id} className="p-3 rounded-lg bg-slate-950 border border-slate-800 space-y-2">
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-mono text-indigo-400">{pr.id}</span>
                            <span className={`text-[10px] px-2 py-0.5 rounded-full font-semibold ${
                              pr.status === 'MERGED_BY_HUMAN'
                                ? 'bg-emerald-500/20 text-emerald-300'
                                : 'bg-amber-500/20 text-amber-300'
                            }`}>
                              {pr.status}
                            </span>
                          </div>
                          <div className="text-xs font-medium text-white">{pr.title}</div>
                          <div className="text-[11px] text-slate-400">{pr.summary}</div>
                          {pr.status !== 'MERGED_BY_HUMAN' && (
                            <button
                              onClick={() => handleApprovePr(pr.id)}
                              className="w-full py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-medium transition"
                            >
                              Approve & Merge PR ({currentRole.label})
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: SANDBOX INSPECTOR */}
          {activeTab === 'sandbox' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-bold text-white">Interactive Sandbox Environment</h2>
                  <p className="text-xs text-slate-400">Live logs, database tables, source code, and test runner inspected by Auto AI tools.</p>
                </div>
                <div className="flex gap-2">
                  {[
                    { id: 'logs', label: 'App Logs', icon: Terminal },
                    { id: 'db', label: 'Database', icon: Database },
                    { id: 'code', label: 'Source Code', icon: Code2 },
                    { id: 'tests', label: 'Test Runner', icon: Play }
                  ].map((t) => {
                    const Icon = t.icon;
                    return (
                      <button
                        key={t.id}
                        onClick={() => setSandboxView(t.id)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 transition ${
                          sandboxView === t.id
                            ? 'bg-indigo-600 text-white'
                            : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                        {t.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {sandboxView === 'logs' && (
                <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 font-mono text-xs space-y-2">
                  {sandbox.logs.map((log) => (
                    <div key={log.id} className="p-2.5 rounded bg-slate-950 border border-slate-800 flex flex-wrap gap-2 items-start">
                      <span className="text-slate-500">{log.ts}</span>
                      <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                        log.level === 'ERROR' ? 'bg-rose-500/20 text-rose-300' :
                        log.level === 'WARN' ? 'bg-amber-500/20 text-amber-300' : 'bg-sky-500/20 text-sky-300'
                      }`}>{log.level}</span>
                      <span className="text-indigo-400">[{log.service}]</span>
                      <span className="text-slate-200 flex-1">{log.message}</span>
                    </div>
                  ))}
                </div>
              )}

              {sandboxView === 'db' && (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  {Object.entries(sandbox.database).map(([tableName, rows]) => (
                    <div key={tableName} className="bg-slate-900 border border-slate-800 rounded-xl p-4 overflow-x-auto">
                      <h3 className="text-xs font-mono font-bold text-indigo-400 mb-3">{tableName}</h3>
                      <table className="w-full text-left text-xs">
                        <thead>
                          <tr className="border-b border-slate-800 text-slate-400">
                            {Object.keys(rows[0] || {}).map((col) => (
                              <th key={col} className="pb-2 pr-3 font-medium">{col}</th>
                            ))}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-800/60">
                          {rows.map((r, idx) => (
                            <tr key={idx} className="text-slate-200">
                              {Object.values(r).map((val, cIdx) => (
                                <td key={cIdx} className="py-2 pr-3 font-mono text-[11px]">{String(val)}</td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ))}
                </div>
              )}

              {sandboxView === 'code' && (
                <div className="grid grid-cols-1 lg:grid-cols-4 gap-4">
                  <div className="space-y-2">
                    {Object.keys(sandbox.sourceFiles).map((f) => (
                      <button
                        key={f}
                        onClick={() => setSelectedFile(f)}
                        className={`w-full text-left px-3 py-2 rounded-lg text-xs font-mono border transition ${
                          selectedFile === f
                            ? 'bg-indigo-600/20 border-indigo-500 text-white'
                            : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
                        }`}
                      >
                        <div>{f}</div>
                        {sandbox.sourceFiles[f].patched && (
                          <span className="text-[10px] text-emerald-400">Patched in Sandbox</span>
                        )}
                      </button>
                    ))}
                  </div>
                  <div className="lg:col-span-3 bg-slate-900 border border-slate-800 rounded-xl p-4">
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-xs font-mono text-indigo-300">{selectedFile}</span>
                      <span className={`text-[10px] px-2 py-0.5 rounded-full font-semibold ${
                        sandbox.sourceFiles[selectedFile]?.patched
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : 'bg-slate-800 text-slate-400'
                      }`}>
                        {sandbox.sourceFiles[selectedFile]?.patched ? 'PATCHED' : 'ORIGINAL'}
                      </span>
                    </div>
                    <pre className="bg-slate-950 border border-slate-800 rounded-lg p-4 text-xs font-mono text-slate-200 overflow-x-auto leading-relaxed">
                      {sandbox.sourceFiles[selectedFile]?.patched
                        ? sandbox.sourceFiles[selectedFile].proposedPatch
                        : sandbox.sourceFiles[selectedFile]?.code}
                    </pre>
                  </div>
                </div>
              )}

              {sandboxView === 'tests' && (
                <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-3">
                  {sandbox.testResults.map((t) => (
                    <div key={t.id} className="p-3 rounded-lg bg-slate-950 border border-slate-800 flex items-center justify-between gap-4">
                      <div>
                        <div className="text-xs font-mono text-indigo-400">{t.suite}</div>
                        <div className="text-sm font-medium text-white">{t.name}</div>
                        {t.error && <div className="text-xs text-rose-400 font-mono mt-1">{t.error}</div>}
                      </div>
                      <div className="flex items-center gap-3 shrink-0">
                        <span className="text-xs text-slate-500 font-mono">{t.durationMs}ms</span>
                        <span className={`px-2.5 py-1 rounded-full text-xs font-bold ${
                          t.status === 'PASSING'
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : 'bg-rose-500/20 text-rose-300'
                        }`}>
                          {t.status}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB 3: PRDs & CONFLICTS */}
          {activeTab === 'prds' && (
            <div className="space-y-4">
              <div>
                <h2 className="text-lg font-bold text-white">Product Requirements & Conflict Resolution</h2>
                <p className="text-xs text-slate-400">Evolving PRDs with decision history protection and explicit stakeholder conflict cards.</p>
              </div>
              <div className="space-y-4">
                {prds.map((prd) => (
                  <div key={prd.id} className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-mono px-2 py-0.5 rounded bg-indigo-500/20 text-indigo-300">{prd.id} v{prd.version}</span>
                          <span className={`text-xs px-2 py-0.5 rounded font-semibold ${
                            prd.status === 'APPROVED' ? 'bg-emerald-500/20 text-emerald-300' : 'bg-amber-500/20 text-amber-300'
                          }`}>{prd.status}</span>
                        </div>
                        <h3 className="text-base font-bold text-white mt-1.5">{prd.title}</h3>
                        <p className="text-xs text-slate-400 mt-0.5">Owner: {prd.owner} {prd.approvedBy ? `• Approved by: ${prd.approvedBy}` : ''}</p>
                      </div>
                      {prd.status !== 'APPROVED' && (
                        <button
                          onClick={() => handleApprovePrd(prd.id)}
                          className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-medium"
                        >
                          Approve PRD ({currentRole.label})
                        </button>
                      )}
                    </div>

                    <p className="text-sm text-slate-300">{prd.problem}</p>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                      <div className="bg-slate-950 p-3 rounded-lg border border-slate-800">
                        <div className="font-semibold text-indigo-300 mb-1.5">Locked Decisions</div>
                        <ul className="list-disc pl-4 space-y-1 text-slate-300">
                          {prd.decisions.map((d, i) => <li key={i}>{d}</li>)}
                        </ul>
                      </div>
                      <div className="bg-slate-950 p-3 rounded-lg border border-slate-800">
                        <div className="font-semibold text-emerald-300 mb-1.5">Acceptance Criteria</div>
                        <ul className="list-disc pl-4 space-y-1 text-slate-300">
                          {prd.acceptanceCriteria.map((a, i) => <li key={i}>{a}</li>)}
                        </ul>
                      </div>
                      <div className="bg-slate-950 p-3 rounded-lg border border-slate-800">
                        <div className="font-semibold text-sky-300 mb-1.5">Success Metrics</div>
                        <ul className="list-disc pl-4 space-y-1 text-slate-300">
                          {prd.metrics.map((m, i) => <li key={i}>{m}</li>)}
                        </ul>
                      </div>
                    </div>

                    {/* Conflict Resolution Cards */}
                    {prd.conflicts && prd.conflicts.length > 0 && (
                      <div className="space-y-2.5 pt-2">
                        {prd.conflicts.map((c) => (
                          <div key={c.id} className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/40 space-y-2">
                            <div className="flex items-center justify-between">
                              <span className="text-xs font-bold text-amber-300 flex items-center gap-1.5">
                                <AlertTriangle className="w-4 h-4" />
                                Stakeholder Conflict {c.id} ({c.status})
                              </span>
                              <span className="text-[11px] text-slate-400">Raised by {c.requestedBy} at {c.createdAt}</span>
                            </div>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                              <div className="bg-slate-950/80 p-2.5 rounded border border-slate-800">
                                <div className="text-slate-400 font-semibold mb-1">Existing Approved Decision:</div>
                                <div className="text-slate-200">{c.existingDecision}</div>
                              </div>
                              <div className="bg-slate-950/80 p-2.5 rounded border border-slate-800">
                                <div className="text-amber-300 font-semibold mb-1">Conflicting Incoming Request:</div>
                                <div className="text-slate-200">{c.newRequest}</div>
                              </div>
                            </div>
                            <div className="text-xs text-slate-300">
                              <strong>Auto AI Recommendation:</strong> {c.recommendation}
                            </div>
                            {c.status === 'OPEN' ? (
                              <div className="flex flex-wrap gap-2 pt-1">
                                <button
                                  onClick={() => handleResolveConflict(prd.id, c.id, 'Retained PRD-101 PII masking; rejected raw exposure.')}
                                  className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-medium"
                                >
                                  Retain Existing Policy (Reject Overwrite)
                                </button>
                                <button
                                  onClick={() => handleResolveConflict(prd.id, c.id, 'Approved scoped last-4-digit verification exception pending Legal sign-off.')}
                                  className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-medium"
                                >
                                  Approve Scoped Compromise (Last-4 Digits Only)
                                </button>
                              </div>
                            ) : (
                              <div className="text-xs text-emerald-400 font-medium">Resolution: {c.resolution}</div>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* TAB 4: TICKETS & FOLLOW-UPS */}
          {activeTab === 'tickets' && (
            <div className="space-y-4">
              <div>
                <h2 className="text-lg font-bold text-white">Engineering Ownership & Automated Follow-ups</h2>
                <p className="text-xs text-slate-400">Track ticket status, blockers, stakeholder follow-ups, post-delivery validation, and reopens.</p>
              </div>
              <div className="space-y-3">
                {tickets.map((t) => (
                  <div key={t.id} className="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-mono px-2 py-0.5 rounded bg-slate-800 text-indigo-300">{t.id}</span>
                        <span className={`text-[11px] px-2 py-0.5 rounded font-semibold ${
                          t.status === 'ESCALATED' ? 'bg-rose-500/20 text-rose-300' :
                          t.status === 'CLOSED_VERIFIED' ? 'bg-emerald-500/20 text-emerald-300' :
                          t.status === 'REOPENED' ? 'bg-amber-500/20 text-amber-300' :
                          'bg-sky-500/20 text-sky-300'
                        }`}>{t.status}</span>
                        <span className="text-xs font-semibold text-slate-400">{t.priority}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => handleTicketAction(t.id, 'followup')}
                          className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-xs text-slate-200 border border-slate-700"
                        >
                          Send Follow-up
                        </button>
                        <button
                          onClick={() => handleTicketAction(t.id, 'validate')}
                          className="px-2.5 py-1 rounded bg-emerald-600/80 hover:bg-emerald-600 text-xs text-white"
                        >
                          Validate & Close
                        </button>
                        <button
                          onClick={() => handleTicketAction(t.id, 'reopen')}
                          className="px-2.5 py-1 rounded bg-rose-600/80 hover:bg-rose-600 text-xs text-white"
                        >
                          Reopen
                        </button>
                      </div>
                    </div>

                    <div className="text-sm font-semibold text-white">{t.title}</div>
                    <div className="text-xs text-slate-400">
                      Assignee: {t.assignee} • Requester: {t.requester} • Last Follow-up: {t.lastFollowUp}
                    </div>

                    {t.blockers.length > 0 && (
                      <div className="text-xs text-amber-300 bg-amber-500/10 border border-amber-500/20 rounded-lg px-3 py-2">
                        <strong>Active Blockers:</strong> {t.blockers.join(' | ')}
                      </div>
                    )}

                    <div className="bg-slate-950 rounded-lg p-3 border border-slate-800 space-y-1">
                      <div className="text-[10px] uppercase text-slate-500 font-semibold">Audit History</div>
                      {t.history.map((h, i) => (
                        <div key={i} className="text-xs text-slate-300">
                          <span className="text-slate-500 font-mono">[{h.ts}]</span>{' '}
                          <span className="text-indigo-300 font-medium">{h.actor}:</span> {h.action}
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* TAB 5: KNOWLEDGE & LEARNING */}
          {activeTab === 'knowledge' && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
              <div className="lg:col-span-2 space-y-3">
                <div>
                  <h2 className="text-lg font-bold text-white">Organizational Knowledge & Memory</h2>
                  <p className="text-xs text-slate-400">Historical bugs, compliance policies, approved PRDs, and human feedback injected into future decisions.</p>
                </div>
                {knowledge.map((k) => (
                  <div key={k.id} className="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-mono text-indigo-400">{k.id} • {k.category}</span>
                      <span className="text-[11px] text-slate-500">{k.source} ({k.updatedAt})</span>
                    </div>
                    <div className="text-sm font-semibold text-white">{k.title}</div>
                    <p className="text-xs text-slate-300 leading-relaxed">{k.content}</p>
                  </div>
                ))}
              </div>

              <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 h-fit">
                <h3 className="text-sm font-bold text-white mb-1 flex items-center gap-1.5">
                  <Plus className="w-4 h-4 text-indigo-400" />
                  Add Human Feedback / Business Rule
                </h3>
                <p className="text-xs text-slate-400 mb-3">Correct an AI decision or teach Auto AI a new domain rule.</p>
                <form onSubmit={handleAddKnowledge} className="space-y-3">
                  <input
                    type="text"
                    value={newRuleTitle}
                    onChange={(e) => setNewRuleTitle(e.target.value)}
                    placeholder="Rule title (e.g., SLA for P1 WhatsApp outages)"
                    className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-indigo-500"
                  />
                  <textarea
                    rows={4}
                    value={newRuleContent}
                    onChange={(e) => setNewRuleContent(e.target.value)}
                    placeholder="Describe the rule, correction, or architectural constraint..."
                    className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-indigo-500"
                  />
                  <button
                    type="submit"
                    className="w-full py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-medium"
                  >
                    Save to Persistent Memory
                  </button>
                </form>
              </div>
            </div>
          )}

          {/* TAB 6: EVAL & OBSERVABILITY */}
          {activeTab === 'observability' && (
            <div className="space-y-5">
              {/* Telemetry KPIs */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
                  <div className="text-xs text-slate-400 flex items-center gap-1.5"><Activity className="w-3.5 h-3.5 text-indigo-400" /> Audit Events</div>
                  <div className="text-2xl font-bold text-white mt-1">{auditLogs.length}</div>
                </div>
                <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
                  <div className="text-xs text-slate-400 flex items-center gap-1.5"><Clock className="w-3.5 h-3.5 text-sky-400" /> Avg Turn Latency</div>
                  <div className="text-2xl font-bold text-white mt-1">{avgLatency} ms</div>
                </div>
                <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
                  <div className="text-xs text-slate-400 flex items-center gap-1.5"><DollarSign className="w-3.5 h-3.5 text-emerald-400" /> Est. Inference Cost</div>
                  <div className="text-2xl font-bold text-white mt-1">${totalCost.toFixed(6)}</div>
                </div>
              </div>

              {/* Automated AI Evaluation Suite */}
              <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-bold text-white">AI Evaluation Framework (5 Mandatory Scenarios)</h3>
                    <p className="text-xs text-slate-400">Verifies classification accuracy, tool grounding, conflict safety, and escalation recovery.</p>
                  </div>
                  <button
                    onClick={handleRunEvalSuite}
                    disabled={isRunningEval}
                    className="px-3.5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-xs font-medium flex items-center gap-1.5"
                  >
                    <Play className="w-3.5 h-3.5" />
                    {isRunningEval ? 'Running Eval...' : 'Run Full Eval Suite'}
                  </button>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-800 text-slate-400">
                        <th className="pb-2 pr-3">ID</th>
                        <th className="pb-2 pr-3">Scenario</th>
                        <th className="pb-2 pr-3">Expected Classification</th>
                        <th className="pb-2 pr-3">Actual</th>
                        <th className="pb-2 pr-3">Tools</th>
                        <th className="pb-2">Result</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/60">
                      {(evalResults.length > 0 ? evalResults : EVAL_TEST_CASES).map((tc) => (
                        <tr key={tc.id} className="text-slate-200">
                          <td className="py-2.5 pr-3 font-mono text-indigo-400">{tc.id}</td>
                          <td className="py-2.5 pr-3 font-medium">{tc.scenario}</td>
                          <td className="py-2.5 pr-3 text-slate-400">{tc.expectedClassification}</td>
                          <td className="py-2.5 pr-3">{tc.actualClassification || '—'}</td>
                          <td className="py-2.5 pr-3 font-mono">{tc.toolCallsCount ?? '—'}</td>
                          <td className="py-2.5">
                            {tc.passed === undefined ? (
                              <span className="text-slate-500">Not run</span>
                            ) : tc.passed ? (
                              <span className="inline-flex items-center gap-1 text-emerald-400 font-semibold">
                                <CheckCircle2 className="w-3.5 h-3.5" /> PASS
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-rose-400 font-semibold">
                                <XCircle className="w-3.5 h-3.5" /> FAIL
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Audit Trail */}
              <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-2">
                <h3 className="text-sm font-bold text-white">Auditable Action & Decision Log</h3>
                <div className="space-y-1.5 max-h-64 overflow-y-auto font-mono text-xs">
                  {auditLogs.map((a) => (
                    <div key={a.id} className="p-2 rounded bg-slate-950 border border-slate-800 flex items-center justify-between gap-3">
                      <div>
                        <span className="text-slate-500">[{a.ts}]</span>{' '}
                        <span className="text-indigo-400">{a.actor}:</span>{' '}
                        <span className="text-slate-200">{a.action}</span>
                      </div>
                      <span className="text-slate-500 shrink-0">{a.latencyMs}ms</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
