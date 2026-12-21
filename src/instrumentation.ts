import type { Instrumentation } from "next";
import { requestErrorLine } from "@/lib/errorReport";

/**
 * Every fault while answering a request, as one structured line in the
 * server log (ADR 0029): a page render, a route handler, a regeneration.
 * The audit error states of spec 05.6 are answers, not faults, and do not
 * come here.
 */
export const onRequestError: Instrumentation.onRequestError = (error, request, context) => {
  console.error(JSON.stringify(requestErrorLine(error, request, context)));
};
