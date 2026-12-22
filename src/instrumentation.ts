import type { Instrumentation } from "next";
import { reportFault } from "@/lib/alerts";
import { requestErrorLine } from "@/lib/errorReport";

/**
 * Every fault while answering a request, as one structured line in the
 * server log (ADR 0029), and an alert when Sentry is set up (ADR 0039): a
 * page render, a route handler, a regeneration.
 * The audit error states of spec 05.6 are answers, not faults, and do not
 * come here.
 */
export const onRequestError: Instrumentation.onRequestError = async (error, request, context) => {
  // Awaited, as Next asks of async work here: the function may stop once it returns.
  await reportFault(requestErrorLine(error, request, context));
};
