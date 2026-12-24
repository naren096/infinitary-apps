import { type ConversationFacts, conversationWorking } from "../session/conversationRules";
import type { ModelSession } from "../session/session";
import type { OutboxTask } from "./sessionHostOutbox";

/** What a task's work reads of what `SessionHost` holds of it. */
export type WorkHeld = Pick<OutboxTask, "task" | "state"> & {
  session: Pick<ModelSession, "isStreaming"> | null;
  opening: Promise<void> | null;
};

type WorkHost<H extends WorkHeld> = {
  held: ReadonlyMap<string, H>;
  /** Background work the task's own client runs (`JobEnds.clientTasks`). */
  clientTasks: (task: string) => number;
  /** Background runs the task started on this computer. */
  runningJobs: (task: string) => number;
};

/** Which of the tasks `SessionHost` holds work here now, and who hears when any starts or all stop. */
export class SessionHostWork<H extends WorkHeld> {
  private readonly listeners = new Set<(working: boolean) => void>();
  private workingNow = false;

  constructor(private readonly host: WorkHost<H>) {}

  /**
   * What this computer knows of the conversation now, for the rules both
   * sides share (`conversationBusy`). Its live session follows Claude's or
   * Pi's own start and stop signals (INF-2332), so it answers for a
   * prompt's turn and for a turn the crewmate carries on by itself alike. A
   * prompt's turn this computer started counts from its start until its end
   * is written (`running`), which covers the moment between the session
   * settling and that end.
   */
  facts(held: H): ConversationFacts {
    return {
      opening: held.opening !== null,
      turn: held.state.running !== undefined,
      streaming: held.session?.isStreaming() === true,
      clientTasks: this.host.clientTasks(held.task),
    };
  }

  /** Whether a turn, or background work of its client, runs for the task here now. */
  working(task: string): boolean {
    const held = this.host.held.get(task);
    return held !== undefined && conversationWorking(this.facts(held));
  }

  /**
   * Hears whether any work runs here, at once and as it changes: a turn, a
   * crewmate's own continuation, or a background run it left going after
   * either. This computer's hold follows it (docs/helper.md, "Staying awake
   * while it works").
   */
  onWorking(listener: (working: boolean) => void): () => void {
    this.listeners.add(listener);
    listener(this.workingNow);
    return () => {
      this.listeners.delete(listener);
    };
  }

  /** Something that starts or ends work happened: tells the listeners when the answer changed. */
  changed(): void {
    const working = [...this.host.held.values()].some(
      (each) =>
        each.state.running !== undefined ||
        each.state.continuing === true ||
        this.host.runningJobs(each.task) > 0 ||
        this.host.clientTasks(each.task) > 0,
    );
    if (working === this.workingNow) return;
    this.workingNow = working;
    for (const listener of this.listeners) listener(working);
  }
}
