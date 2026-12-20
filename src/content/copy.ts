/**
 * A user-facing string and where it came from.
 *
 * WORDING IS PRIYANSH'S (spec 01, Ownership). `placeholder: false` means the
 * sentence is quoted from the plan or the specs. `placeholder: true` means
 * the developer wrote a stand-in so the product could be built, and it must
 * be replaced. `pnpm placeholders` lists every stand-in.
 */
export type Copy = { text: string; placeholder: boolean };

/** Wording quoted from the plan or the specs. */
export const fromPlan = (text: string): Copy => ({ text, placeholder: false });
/** A developer's stand-in, to be replaced by Priyansh. */
export const placeholder = (text: string): Copy => ({ text, placeholder: true });
