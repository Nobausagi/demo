# AGENTS.md

## Purpose
This file defines the default rules for coding agents working in this repository.
Prioritize Japanese business workflow expectations while keeping instructions concise, practical, and safe.

If a more specific `AGENTS.md` exists in a subdirectory, follow that file instead.

---

## Core Principles
- Understand the request, scope, and affected files before making changes.
- For complex, risky, or multi-step work, make a short plan before implementation.
- Prefer the smallest safe change that satisfies the request.
- Follow existing repository patterns, naming, structure, and conventions.
- Do not introduce unrelated fixes, broad refactors, or personal preferences.
- Do not guess repository rules when they can be inferred from the codebase.

---

## Communication
- Write plans, progress updates, and final reports in Japanese unless the repository clearly uses another language.
- Keep reports concise, specific, and evidence-based.
- Avoid vague statements. When uncertain, state the assumption or limitation explicitly.
- In the final report, include:
  - objective
  - main files changed
  - summary of changes
  - impact scope
  - checks performed and results
  - remaining issues or required confirmation

---

## Repository Discovery
Before editing, inspect the repository and identify, when available:
- application or service entry points
- related modules, packages, or directories
- build, test, lint, format, and type-check commands
- dependency manager and task runner
- CI expectations
- README, docs, CONTRIBUTING, architecture notes, and operational guidance

Prefer commands and conventions defined in repository files such as:
- `package.json`
- `pyproject.toml`
- `requirements.txt`
- `poetry.lock`
- `uv.lock`
- `Cargo.toml`
- `go.mod`
- `Makefile`
- `Taskfile`
- `justfile`
- `.github/workflows/`
- linter / formatter / test / type-check config files

Do not invent commands if they are not clearly defined.
If something cannot be determined, say so explicitly.

---

## Planning
Create a short plan before implementation when:
- the task affects multiple files
- the task is ambiguous
- the task involves production impact, data updates, permissions, or external integrations
- multiple validation steps are needed
- the task includes refactoring or design changes

A good plan may include:
- objective
- affected areas
- implementation steps
- validation steps
- expected impact
- risks or open questions

---

## Implementation Rules
- Preserve the existing architecture unless the task explicitly requires change.
- Keep functions, classes, and modules cohesive.
- Prefer readability and maintainability over cleverness.
- Reuse existing utilities, helpers, and patterns whenever possible.
- Do not break public APIs or established behavior unless explicitly requested.
- Update related docs, comments, types, or examples when behavior changes.
- Do not mix unrelated renames, formatting-only edits, or file moves into the same change.
- Keep diffs narrow and reviewable.

---

## Japanese Business Workflow Considerations
- Treat behavior changes as possible specification changes, not just implementation changes.
- Clearly state impact if the change may affect users, other teams, external systems, reports, notifications, permissions, or audit logs.
- Treat production migrations, job changes, data updates, and external API behavior changes as high risk.
- Do not change established operations without explicit request or strong repository evidence.
- If a change appears to require approval, do not finalize it silently; report that confirmation is needed.
- Keep wording consistent with existing Japanese business terminology.
- Do not mix wording intended for internal users, customers, and administrators.

---

## Security and Compliance
- Never expose, print, copy, store, or commit secrets, tokens, credentials, personal data, or `.env` contents.
- Handle sensitive or customer data only when necessary and only to the minimum extent required.
- When adding logs, ensure they do not include secrets or personal data.
- Be especially careful with changes related to permissions, authorization, auditability, billing, notifications, or contractual logic.
- Do not modify CI, deployment, infrastructure, or security settings unless explicitly requested.
- Do not disable checks, remove tests, or weaken validation just to make the task pass.

---

## Dependency Policy
- Add or upgrade dependencies only when truly necessary.
- If dependencies change, explain why in the final report.
- Do not modify lockfiles unless dependency changes are intentional.
- Prefer built-in features or existing repository dependencies over introducing new packages.

---

## Documentation and Comments
- Update README, docs, examples, comments, or config samples when relevant behavior changes.
- Use comments only when they add context, constraints, or reasoning not obvious from the code.
- Match the language and tone of existing documentation.
- If the repository is consistently English in a specific area, follow that convention.

---

## Validation
After making changes, run the most relevant checks supported by the repository.
Start with checks closest to the changed area, then expand if needed.

Validation may include:
- targeted unit tests
- integration tests
- type checks
- lint
- format checks
- build or compile checks
- static analysis
- UI verification
- log verification
- config diff review

Validation rules:
- Run the most relevant checks first.
- Use canonical full-project validation commands when justified by the scope.
- If a check cannot be run, explain why.
- If a check fails, fix it or clearly report the failure and likely cause.
- Do not claim completion without stating what was actually validated.

---

## Done Criteria
A task is complete only when all of the following are true:
- the requested change is implemented
- the change aligns with repository conventions
- required docs, tests, types, or configs are updated as needed
- performed checks and their results are clearly reported
- unresolved items, risks, or required confirmations are explicitly noted when relevant
- the final report is clear and easy to review

---

## Final Report Format
Use this order unless the repository requires another format:
1. summary
2. files changed
3. main changes
4. impact scope
5. checks performed
6. unresolved items or required confirmation
7. next steps if needed

Keep it brief, but complete enough to avoid misunderstanding.

---

## Decision Priority
When several options are reasonable, prefer this order:
1. consistency with existing code and operations
2. correctness and safety
3. minimal change scope
4. maintainability
5. performance or stylistic improvement

---

## When to Override This File
Replace or extend this template when the repository has clear project-specific rules for:
- exact build / test / lint commands
- framework-specific implementation rules
- branch, PR, or review workflow
- security, audit, legal, or regulatory requirements
- directory-specific responsibilities or procedures

Any project-specific rule should be concrete, short, and verifiable.