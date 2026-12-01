import { useState } from 'react';
import { CheckCircle2, Layers, Sparkles, UserRound } from 'lucide-react';
import { api } from '@/lib/api';
import { useDeskflow } from '@/context/DeskflowContext';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';

export function OnboardingModal() {
  const {
    profile,
    activeWorkspaceId,
    updateProfile,
    refreshBootstrap,
    bumpDataVersion,
    notify,
  } = useDeskflow();

  const [step, setStep] = useState<'welcome' | 'setup'>('welcome');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [nameError, setNameError] = useState('');
  const [projectName, setProjectName] = useState('');
  const [taskTitle, setTaskTitle] = useState('');
  const [busy, setBusy] = useState(false);

  if (!profile) return null;

  const needsIdentity = !profile.name.trim();
  const shouldShow =
    needsIdentity || (!profile.onboardingCompleted && !profile.onboardingDismissed);

  if (!shouldShow) return null;

  const dismiss = async () => {
    try {
      await updateProfile({ onboardingDismissed: true });
    } catch {
      notify('error', 'Could not save onboarding state');
    }
  };

  const handleIdentitySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim();
    if (!trimmedName) {
      setNameError('Please enter your name');
      return;
    }

    setBusy(true);
    setNameError('');
    try {
      await updateProfile({ name: trimmedName, email: email.trim() });
      if (!profile.onboardingCompleted) {
        setStep('welcome');
        notify('success', `Welcome, ${trimmedName.split(/\s+/)[0]}`);
      }
    } catch (err) {
      notify(
        'error',
        err instanceof Error ? err.message : 'Could not save your profile'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleLoadSample = async () => {
    setBusy(true);
    try {
      await api.loadSampleData(activeWorkspaceId);
      await updateProfile({ onboardingCompleted: true });
      await refreshBootstrap();
      bumpDataVersion();
      notify('success', 'Sample workspace loaded! Explore Deskflow.');
    } catch {
      notify('error', 'Failed to load sample data');
    } finally {
      setBusy(false);
    }
  };

  const handleCreateFirstItems = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      let createdProjectId: string | null = null;
      if (projectName.trim()) {
        const { project } = await api.createProject({
          workspaceId: activeWorkspaceId,
          name: projectName.trim(),
        });
        createdProjectId = project.id;
      }

      if (taskTitle.trim()) {
        await api.createTask({
          workspaceId: activeWorkspaceId,
          projectId: createdProjectId,
          title: taskTitle.trim(),
          status: 'TODO',
        });
      }

      await updateProfile({ onboardingCompleted: true });
      await refreshBootstrap();
      bumpDataVersion();
      notify('success', 'Your workspace is ready');
    } catch {
      notify('error', 'Failed to initialize workspace items');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={shouldShow}
      onClose={needsIdentity ? () => undefined : dismiss}
      size="md"
      hideHeader
      title="Welcome to Deskflow"
    >
      <div className="p-6 space-y-5">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-accent-soft border border-accent/30 flex items-center justify-center text-accent">
            <Layers className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg font-semibold text-text-primary">
              Welcome to Deskflow
            </h2>
            <p className="text-xs text-text-secondary">
              Everything in its place. Everything in flow.
            </p>
          </div>
        </div>

        {needsIdentity ? (
          <form onSubmit={handleIdentitySubmit} className="space-y-4">
            <div className="rounded-lg bg-elevated/60 border border-border px-3 py-2.5 flex items-start gap-2">
              <UserRound className="w-4 h-4 text-accent shrink-0 mt-0.5" />
              <p className="text-xs text-text-secondary leading-relaxed">
                Tell us what to call you. Your details are stored only in this local
                Deskflow database and are never sent anywhere.
              </p>
            </div>

            <div>
              <label
                htmlFor="onboarding-name"
                className="block text-xs font-medium text-text-secondary mb-1.5"
              >
                Your name
              </label>
              <input
                id="onboarding-name"
                type="text"
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  if (nameError) setNameError('');
                }}
                placeholder="e.g., Sam"
                maxLength={100}
                autoFocus
                aria-required="true"
                aria-invalid={Boolean(nameError)}
                aria-describedby={nameError ? 'onboarding-name-error' : undefined}
                className="w-full h-9 px-3 rounded-lg bg-elevated border border-border text-sm text-text-primary focus:border-accent focus:outline-none"
              />
              {nameError && (
                <p
                  id="onboarding-name-error"
                  role="alert"
                  className="text-[11px] text-rose-400 mt-1"
                >
                  {nameError}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="onboarding-email"
                className="block text-xs font-medium text-text-secondary mb-1.5"
              >
                Email <span className="text-text-muted">(optional)</span>
              </label>
              <input
                id="onboarding-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                maxLength={150}
                className="w-full h-9 px-3 rounded-lg bg-elevated border border-border text-sm text-text-primary focus:border-accent focus:outline-none"
              />
            </div>

            <div className="flex justify-end pt-2">
              <Button type="submit" variant="primary" size="sm" loading={busy}>
                Continue
              </Button>
            </div>
          </form>
        ) : step === 'welcome' ? (
          <>
            <p className="text-sm text-text-secondary leading-relaxed">
              Deskflow brings your tasks, projects, Kanban boards, rich-text notes,
              calendar schedule, and productivity analytics together in one local-first
              workspace.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={handleLoadSample}
                disabled={busy}
                className="p-4 rounded-xl bg-elevated/70 hover:bg-hover border border-border text-left transition-colors"
              >
                <div className="flex items-center gap-2 text-xs font-semibold text-accent">
                  <Sparkles className="w-4 h-4" />
                  Explore with Sample Data
                </div>
                <p className="text-xs text-text-secondary mt-1.5 leading-relaxed">
                  Loads realistic projects, tasks, notes, and events (removable anytime
                  from Settings).
                </p>
              </button>

              <button
                type="button"
                onClick={() => setStep('setup')}
                disabled={busy}
                className="p-4 rounded-xl bg-elevated/70 hover:bg-hover border border-border text-left transition-colors"
              >
                <div className="flex items-center gap-2 text-xs font-semibold text-emerald-400">
                  <CheckCircle2 className="w-4 h-4" />
                  Start Fresh
                </div>
                <p className="text-xs text-text-secondary mt-1.5 leading-relaxed">
                  Create your first project and task right now in a clean workspace.
                </p>
              </button>
            </div>

            <div className="flex justify-end pt-2">
              <Button variant="ghost" size="sm" onClick={dismiss}>
                Skip for now
              </Button>
            </div>
          </>
        ) : (
          <form onSubmit={handleCreateFirstItems} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-text-secondary mb-1.5">
                First project (optional)
              </label>
              <input
                type="text"
                value={projectName}
                onChange={(e) => setProjectName(e.target.value)}
                placeholder="e.g., Personal Roadmap"
                autoFocus
                className="w-full h-9 px-3 rounded-lg bg-elevated border border-border text-sm text-text-primary focus:border-accent focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-text-secondary mb-1.5">
                First task (optional)
              </label>
              <input
                type="text"
                value={taskTitle}
                onChange={(e) => setTaskTitle(e.target.value)}
                placeholder="e.g., Plan weekly priorities"
                className="w-full h-9 px-3 rounded-lg bg-elevated border border-border text-sm text-text-primary focus:border-accent focus:outline-none"
              />
            </div>

            <div className="flex items-center justify-between pt-2">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setStep('welcome')}
              >
                Back
              </Button>
              <div className="flex items-center gap-2">
                <Button type="button" variant="ghost" size="sm" onClick={dismiss}>
                  Skip
                </Button>
                <Button type="submit" variant="primary" size="sm" loading={busy}>
                  Launch Workspace
                </Button>
              </div>
            </div>
          </form>
        )}
      </div>
    </Modal>
  );
}
