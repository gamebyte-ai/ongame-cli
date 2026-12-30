import {finaleAt, showAt, stepAt} from './program.mjs';

const usual = 2.4; // seconds a shell climbs, unless it says otherwise

// Everything that is in the sky or on its way: the show that runs by itself, and what people add.
export class Launches {
  #own = [];
  #quiet = []; // when the show holds back: from one second to another
  #step = null; // the step of the breakdown that was shown last

  // All of it, around a moment.
  at(clock) { return [...showAt(clock).filter(({burst}) => !this.#quiet.some(([from, to]) => burst > from && burst < to)), ...this.#own]; }

  // Hold the show back for a while. Shells that are already climbing still burst.
  hush(clock, seconds) { this.#quiet = [...this.#quiet.filter(([, to]) => to > clock - 25), [clock + usual, clock + seconds]]; }
  add(clock, launches) { this.#own = [...this.#own.filter(({burst}) => burst > clock - 25), ...launches].slice(-90); }
  // Take back whatever still waits on the barge.
  recall(clock) { this.#own = this.#own.filter(({burst, climb = usual}) => burst - climb <= clock); }
  // The show goes on, with shells that leave the barge from now on.
  resume(clock) { this.#quiet = [[0, clock + usual]]; }
  // An empty sky, and nothing by itself for a while.
  clear(clock, seconds) { this.#step = null; this.#own = []; this.#quiet = [[0, clock + seconds]]; }

  finale(clock, narrow) {
    this.recall(clock);
    this.hush(clock, 17);
    this.add(clock, finaleAt(clock + 2.9, narrow));
  }
  // What a step of the breakdown shows: right away, and then over and over for as long as it lasts.
  step(key, clock, narrow) {
    if (key === this.#step && this.#own.some(({burst}) => burst > clock - 2.2)) return;
    if (key !== this.#step) this.recall(clock);
    this.#step = key;
    this.hush(clock, 9);
    this.add(clock, stepAt(key, clock, narrow));
  }

  // When a new shell may burst, at `wanted` or a little later. Bursts start at no more than three
  // moments in any second, or a fast finger could make the whole sky flash. Where there's no room for
  // another moment, the shell joins the next one.
  soonest(clock, wanted) {
    const moments = [...new Set(this.at(clock).map(({burst}) => +burst.toFixed(2)))].sort((a, b) => a - b);
    const all = [...moments, wanted].sort((a, b) => a - b), i = all.indexOf(wanted);
    if (![0, 1, 2, 3].some(back => all[i - back + 3] - all[i - back] < 1)) return wanted;
    return moments.find(moment => moment >= wanted) ?? moments.at(-3) + 1.01;
  }
}
