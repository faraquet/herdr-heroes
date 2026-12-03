const generic = /^(?:waiting (?:for|on) (?:your |user )?(?:reply|response|input|approval|permission)|(?:approval|permission|input) (?:needed|required|requested)|needs (?:your )?(?:approval|input)|blocked)[.!…]*$/i;

export function reportedQuestion(report) {
  if (report?.state && report.state !== "blocked") return "";
  const text = (report?.msg || "").trim().replace(/\s+/g, " ");
  return generic.test(text) ? "" : text;
}

export function screenQuestion(screen) {
  const lines = screen.split(/\r?\n/).slice(-50)
    .map(line => line.replace(/^[\s│┃]+|[\s│┃]+$/g, ""));
  const option = /^(?:[❯›>☐☑◯●]\s*)?(?:\d+[.)]\s+|Yes\b|No\b|Allow once\b|Always allow\b|Deny\b)/i;
  let end = lines.length;
  // A menu may follow older prompts. Only the last group of choices is current.
  for (let i = lines.length - 1; i >= 0; i--) {
    if (!option.test(lines[i])) continue;
    end = i;
    while (end > 0 && (!lines[end - 1] || option.test(lines[end - 1]))) end--;
    break;
  }

  const context = lines.slice(Math.max(0, end - 16), end);
  const paragraphs = context.join("\n").split(/\n\s*\n|\n(?=[•●⏺❯›>$]|─{3})/)
    .map(p => p.replace(/^[•●⏺]\s*/, "").replace(/\s+/g, " ").trim());
  if (end < lines.length) {
    const reason = context.join("\n").match(/(?:^|\n)Reason:\s*([^\n]+(?:\n(?!\s*$|[$›❯>│─])[^\n]+)*)/im);
    if (reason) return reason[1].replace(/\s+/g, " ").trim();
  }
  for (let i = paragraphs.length - 1; i >= 0; i--) {
    const p = paragraphs[i];
    if (!p || /^[─╭╰┌└]/.test(p)) continue;
    if (/^[›❯>$]/.test(p)) break;
    if (/\?$/.test(p) && (end < lines.length || i === paragraphs.length - 1)) return p;
    if (end === lines.length) break;
  }
  return "";
}
