import type { IssueCode } from '../../../server/services/workflow-validate';

/**
 * German texts (message ids of the wfcanvas catalog) of the issues server/services/workflow-validate.ts finds – the same list as its
 * ISSUE_TEXT (tests/workflow-validate.test.ts keeps them equal). Kept here as literals so the translation check sees them.
 */
export const ISSUE_TEXT: Record<IssueCode, string> = {
  required: "Required field missing: {field}",
  email_empty: "Subject and text are missing",
  text_missing: "Text is missing",
  tags_empty: "Enter at least one tag",
  field_missing: "Choose a field",
  wait_amount: "Duration is missing",
  wait_date: "Date is missing",
  conditions_empty: "Condition is missing",
  condition_incomplete: "Condition incomplete (field or value missing)",
  pipeline_missing: "Choose a pipeline",
  status_missing: "Choose a status",
  title_missing: "Title is missing",
  url_invalid: "URL is missing or does not start with http(s)://",
  workflow_missing: "Choose a workflow",
  channels_missing: "Choose at least one channel",
  split_paths: "Add at least two paths",
  target_missing: "The jump target does not exist (any more) – choose the step again",
};
