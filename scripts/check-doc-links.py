#!/usr/bin/env python3
"""Check cross-references between markdown docs for broken links.

Full-repo mode walks the standing docs (AGENTS.md, CLAUDE.md, CHANGELOG.md, README.md,
apps/e2e/README.md, docs/), the skills tree (.agents/), the substrate bands (.memory/,
.research/ — skipping their raw and snapshot tiers) and the NextUp static docs inside
.work/ (orchestrator.md, operator.md, briefs/**). NextUp item and record files
(.work/backlog, open, closed, records) and .work.legacy-staging are never walked: items
are transient by design and carry their own references.

Two checks run:

1. Reference resolution. Markdown links resolve file-relative first; backtick paths are
   repo-rooted. In standing docs and skills every rooted backtick path must exist (after
   stripping a ``:line`` / ``:a-b`` suffix or ``#fragment``); in the research, memory and
   changelog tiers only ``.md`` backtick paths are validated, because those documents may
   legitimately describe layouts that are proposals or history.
2. durable-refs. A standing document under docs/, README.md, AGENTS.md, CLAUDE.md,
   CHANGELOG.md or .agents/ must not link to or cite a NextUp item path under
   .work/backlog, .work/open or .work/closed: such references rot the moment the item
   moves. Name the behaviour or the durable output instead.

This is a self-contained project: its docs must stand alone in a standalone clone. The
boundary walk identifies any nested `.memory/`-bearing sub-project and flags markdown
links that escape its root; in a self-contained project the walk simply finds nothing.

Usage:
    python3 scripts/check-doc-links.py                   # full scan + boundary check
    python3 scripts/check-doc-links.py --files a.md b.md  # staged-file mode (pre-commit hook)
"""

import argparse
import re
import subprocess
import sys
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parent.parent
DOCS_DIR = REPO_ROOT / "docs"

# Repo-rooted prefixes recognized in backtick paths. `.claude/` is gone (its rules and
# skills were retired or moved to .agents/skills/), so it is no longer a valid target.
ROOTED_GROUP = (
    r"(?:docs|apps|packages|scripts|workers|reference|\.memory|\.work|\.research|\.agents)"
)
ROOTED_FILES = ("CHANGELOG.md", "AGENTS.md", "CLAUDE.md", "README.md")
BACKTICK_PATTERN = rf"`({ROOTED_GROUP}/[^\s`]+|{('|'.join(ROOTED_FILES))})`"
BACKTICK_RE = re.compile(BACKTICK_PATTERN)
BACKTICK_MD_RE = re.compile(rf"`({ROOTED_GROUP}/[^\s`]+\.md|{('|'.join(ROOTED_FILES))})`")

# Markdown links: [text](foo.md) or [text](../.work/orchestrator.md)
MD_LINK_RE = re.compile(r"\[[^\]]*\]\(([^)]+\.md)\)")
# Inline code span — stripped before extracting MD_LINK_RE so example markdown inside
# backticks (`[text](path.md)`) isn't flagged.
INLINE_CODE_RE = re.compile(r"`[^`\n]*`")

# ``path.ts:12``, ``path.ts:12-40``, ``path.ts:12,40-44`` and ``path.md#section``
LOCATION_SUFFIX_RE = re.compile(r"(?::\d+(?:-\d+)?(?:,\d+(?:-\d+)?)*)?(?:#[^\s/]*)?$")

# NextUp item directories: transient by design, never a durable reference target.
WORK_ITEM_DIR_RE = re.compile(r"(?:^|/)\.work/(?:backlog|open|closed)(?:/|$)")

# Snapshot / raw tiers whose internal references are historical by design.
MEMORY_SKIP_DIRS = frozenset({"sessions", "scratchpad"})
RESEARCH_SKIP_DIRS = frozenset({"reference"})
WORK_ITEM_DIRS = ("backlog", "open", "closed", "records")
WORK_STATIC_DOCS = ("orchestrator.md", "operator.md", "briefs")

# Documents whose rooted backtick paths are all validated (not only .md).
STRICT_ROOTED_PREFIXES = (
    "docs/", ".agents/", ".work/orchestrator.md", ".work/operator.md", ".work/briefs/",
    "apps/e2e/README.md",
)


def is_historical_or_glob(raw: str) -> bool:
    """Skip glob patterns in backtick refs."""
    return "*" in raw or "?" in raw


def is_template_placeholder(raw: str) -> bool:
    """Skip paths containing template-shape markers — `[slug]`, `<version>`, `{name}`."""
    return ("[" in raw and "]" in raw) or ("<" in raw and ">" in raw) or ("{" in raw and "}" in raw)


def strip_location(raw: str) -> str:
    """Drop a trailing ``:line`` / ``:a-b,c`` suffix or ``#fragment`` from a backtick path."""
    return LOCATION_SUFFIX_RE.sub("", raw)


def is_gitignored(path: Path) -> bool:
    """True when git ignores the path (generated or runtime artifacts may legitimately be absent).

    A directory-only pattern such as ``apps/e2e/test-results/`` matches only a path git can
    classify as a directory. Before the first run creates that directory, git needs the trailing
    slash to do so, and ``Path`` has already dropped it, so the directory form is probed too.
    """
    for candidate in (str(path), f"{path}/"):
        try:
            result = subprocess.run(
                ["git", "check-ignore", "-q", "--", candidate],
                cwd=REPO_ROOT, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
            )
        except OSError:
            return False
        if result.returncode == 0:
            return True
    return False


def strict_rooted(filepath: Path) -> bool:
    """Standing docs and skills validate every rooted backtick path, not only .md ones."""
    try:
        rel = filepath.resolve().relative_to(REPO_ROOT).as_posix()
    except ValueError:
        return False
    if rel in ("AGENTS.md", "CLAUDE.md", "README.md"):
        return True
    return any(rel.startswith(prefix) or rel == prefix.rstrip("/") for prefix in STRICT_ROOTED_PREFIXES)


def durable_scope(filepath: Path) -> bool:
    """Standing documents that must never link into a NextUp item path."""
    try:
        rel = filepath.resolve().relative_to(REPO_ROOT).as_posix()
    except ValueError:
        return False
    return (
        rel in ("README.md", "AGENTS.md", "CLAUDE.md", "CHANGELOG.md")
        or rel.startswith("docs/")
        or rel.startswith(".agents/")
    )


# ── File discovery ──

def walk_md(root: Path, skip_dirs: frozenset[str], out: list[Path]) -> None:
    if not root.is_dir():
        return
    for path in sorted(root.rglob("*.md")):
        if any(part in skip_dirs or part == "node_modules" for part in path.relative_to(root).parts[:-1]):
            continue
        out.append(path)


def in_walk_scope(filepath: Path) -> bool:
    """True when filepath belongs to the same markdown scope that full-repo mode walks.

    Keeps pre-commit ``--files`` mode aligned with ``collect_full_walk()``: transient
    NextUp item/record files (.work/{backlog,open,closed,records}), historical
    .memory/{sessions,scratchpad}, and raw .research/reference files are excluded.
    """
    try:
        rel_path = filepath.resolve().relative_to(REPO_ROOT)
    except ValueError:
        return False
    if rel_path.suffix != ".md":
        return False
    parts = rel_path.parts
    if "node_modules" in parts[:-1]:
        return False
    rel = rel_path.as_posix()
    if rel in ("AGENTS.md", "CLAUDE.md", "CHANGELOG.md", "README.md", "apps/e2e/README.md"):
        return True
    if parts[0] in ("docs", ".agents"):
        return True
    if parts[0] == ".memory":
        return not any(part in MEMORY_SKIP_DIRS for part in parts[1:-1])
    if parts[0] == ".research":
        return not any(part in RESEARCH_SKIP_DIRS for part in parts[1:-1])
    if parts[0] == ".work" and len(parts) >= 2:
        if len(parts) == 2 and parts[1] in WORK_STATIC_DOCS:
            return True
        if len(parts) >= 3 and parts[1] in WORK_STATIC_DOCS and (REPO_ROOT / ".work" / parts[1]).is_dir():
            return True
    return False


def collect_full_walk() -> list[Path]:
    """Every markdown file the full scan reads."""
    files: list[Path] = []
    for name in ("AGENTS.md", "CLAUDE.md", "CHANGELOG.md", "README.md"):
        path = REPO_ROOT / name
        if path.exists():
            files.append(path)
    e2e_readme = REPO_ROOT / "apps/e2e/README.md"
    if e2e_readme.exists():
        files.append(e2e_readme)
    walk_md(DOCS_DIR, frozenset(), files)
    walk_md(REPO_ROOT / ".agents", frozenset(), files)
    walk_md(REPO_ROOT / ".memory", MEMORY_SKIP_DIRS, files)
    walk_md(REPO_ROOT / ".research", RESEARCH_SKIP_DIRS, files)
    # NextUp static docs only; item and record directories are transient and never walked.
    work = REPO_ROOT / ".work"
    for name in WORK_STATIC_DOCS:
        path = work / name
        if path.is_file():
            files.append(path)
        elif path.is_dir():
            walk_md(path, frozenset(), files)
    return sorted(set(files))


# ── Reference extraction ──

def find_references(filepath: Path, sub_projects: list[Path] | None = None) -> list[tuple[int, str, str]]:
    """Return list of (line_number, raw_ref, resolved_path_or_None) from a file."""
    refs = []
    text = filepath.read_text(encoding="utf-8")
    file_dir = filepath.parent
    project_root = (
        find_sub_project_for(filepath, sub_projects) if sub_projects else None
    ) or REPO_ROOT
    try:
        rel_file = filepath.resolve().relative_to(REPO_ROOT).as_posix()
    except ValueError:
        rel_file = ""
    is_research_file = rel_file.startswith(".research/")
    backtick_re = BACKTICK_RE if strict_rooted(filepath) else BACKTICK_MD_RE

    in_fenced = False
    for i, line in enumerate(text.splitlines(), start=1):
        # Skip fenced code blocks — examples inside ``` are not live references.
        if line.lstrip().startswith("```"):
            in_fenced = not in_fenced
            continue
        if in_fenced:
            continue

        # Backtick paths are prose mentions, resolved against the repo root (or the
        # owning sub-project root for a nested project). Preserved ARD `.research/`
        # artifacts retain their historical `.work/` mentions untouched.
        for match in backtick_re.finditer(line):
            raw = match.group(1)
            if is_template_placeholder(raw) or is_historical_or_glob(raw):
                continue
            if is_research_file and raw.startswith(".work/"):
                continue
            target = strip_location(raw)
            candidates = [REPO_ROOT / target, project_root / target]
            resolved = next((c for c in candidates if c.exists()), candidates[0])
            refs.append((i, raw, str(resolved)))

        # Strip inline code spans before extracting markdown links — example
        # bad-link snippets in rule files live inside `...`, shouldn't flag.
        link_line = INLINE_CODE_RE.sub(" ", line)
        for match in MD_LINK_RE.finditer(link_line):
            raw = match.group(1)
            if raw.startswith(("http://", "https://")):
                continue
            if is_template_placeholder(raw) or is_historical_or_glob(raw):
                continue
            # File-relative resolution first; fall back to repo-rooted when the path
            # looks rooted and the relative target does not exist.
            relative = (file_dir / raw.split("#", 1)[0]).resolve()
            if relative.exists() or not raw.startswith(tuple(f"{p}/" for p in ("docs", "apps", "packages", "reference"))):
                resolved = relative
            else:
                resolved = REPO_ROOT / raw
            refs.append((i, raw, str(resolved)))

    # Deduplicate (same line, same ref)
    seen = set()
    unique = []
    for line_no, raw, resolved in refs:
        key = (line_no, raw)
        if key not in seen:
            seen.add(key)
            unique.append((line_no, raw, resolved))
    return unique


def find_durable_violations(filepath: Path) -> list[tuple[int, str, str]]:
    """Links or backtick citations from a standing document into a NextUp item path."""
    violations = []
    text = filepath.read_text(encoding="utf-8")
    in_fenced = False
    for i, line in enumerate(text.splitlines(), start=1):
        if line.lstrip().startswith("```"):
            in_fenced = not in_fenced
            continue
        if in_fenced:
            continue
        for match in BACKTICK_RE.finditer(line):
            raw = match.group(1)
            if is_template_placeholder(raw) or is_historical_or_glob(raw):
                continue
            if WORK_ITEM_DIR_RE.search(strip_location(raw)):
                violations.append((i, "backtick path", raw))
        link_line = INLINE_CODE_RE.sub(" ", line)
        for match in MD_LINK_RE.finditer(link_line):
            raw = match.group(1)
            if raw.startswith(("http://", "https://", "#", "mailto:")):
                continue
            if is_template_placeholder(raw) or is_historical_or_glob(raw):
                continue
            resolved = str((filepath.parent / raw.split("#", 1)[0]).resolve())
            if WORK_ITEM_DIR_RE.search(resolved.replace(str(REPO_ROOT) + "/", "")) or WORK_ITEM_DIR_RE.search(raw):
                violations.append((i, "markdown link", raw))
    return violations


# ── Sub-project boundary check ──

def find_sub_projects() -> list[Path]:
    """Find any nested sub-project roots (dirs containing .memory/, excluding repo root)."""
    sub_projects = []
    for depth_glob in ("*/.memory", "*/*/.memory", "*/*/*/.memory"):
        for memory_dir in REPO_ROOT.glob(depth_glob):
            if memory_dir.is_dir():
                sub_projects.append(memory_dir.parent)
    return sub_projects


def find_sub_project_for(file_path: Path, sub_projects: list[Path]) -> Path | None:
    """Return the nested sub-project root containing file_path, or None if at the project root."""
    try:
        abs_path = file_path.resolve()
    except OSError:
        return None
    for project_root in sub_projects:
        try:
            abs_path.relative_to(project_root)
            return project_root
        except ValueError:
            continue
    return None


def check_cross_boundary(filepath: Path, project_root: Path) -> list[tuple[int, str, str]]:
    """For files inside a sub-project, find any markdown link that escapes the project root."""
    violations = []
    text = filepath.read_text(encoding="utf-8")
    file_dir = filepath.parent
    in_fenced = False
    for i, line in enumerate(text.splitlines(), start=1):
        if line.lstrip().startswith("```"):
            in_fenced = not in_fenced
            continue
        if in_fenced:
            continue
        for match in MD_LINK_RE.finditer(line):
            raw = match.group(1)
            if raw.startswith(("http://", "https://", "#", "mailto:")):
                continue
            if "[" in raw and "]" in raw:
                continue
            target = raw.split("#", 1)[0]
            if not target:
                continue
            resolved = (file_dir / target).resolve()
            try:
                resolved.relative_to(project_root)
            except ValueError:
                violations.append((i, raw, str(resolved)))
    return violations


# ── Main ──

def main():
    parser = argparse.ArgumentParser(description="Check doc cross-references")
    parser.add_argument("--files", nargs="+", metavar="PATH",
                        help="Check only the listed files (pre-commit mode). "
                             "Boundary and durable-refs checks still run for them.")
    args = parser.parse_args()

    sub_projects = find_sub_projects()

    if args.files:
        staged = []
        for f in args.files:
            p = Path(f) if Path(f).is_absolute() else REPO_ROOT / f
            if p.exists() and in_walk_scope(p):
                staged.append(p.resolve())
        md_files = sorted(set(staged))
        if not md_files:
            return 0
    else:
        md_files = collect_full_walk()
        if not md_files:
            print("No markdown files found to check")
            return 0

    broken = []
    durable = []
    total_refs = 0

    for filepath in md_files:
        refs = find_references(filepath, sub_projects)
        total_refs += len(refs)
        rel_path = filepath.relative_to(REPO_ROOT)
        for line_no, raw, resolved in refs:
            if not Path(resolved).exists() and not is_gitignored(Path(resolved)):
                broken.append((str(rel_path), line_no, raw))
        if durable_scope(filepath):
            for line_no, kind, raw in find_durable_violations(filepath):
                durable.append((str(rel_path), line_no, kind, raw))

    # Report
    if broken:
        print(f"Found {len(broken)} broken reference(s):\n")
        for filepath, line_no, raw in broken:
            print(f"  {filepath}:{line_no}  →  {raw}")
        print()
    else:
        print(f"All {total_refs} references OK across {len(md_files)} files.")

    if durable:
        print(f"Found {len(durable)} durable→.work/ item reference(s) "
              "(standing docs must not link into backlog/, open/ or closed/):\n")
        for filepath, line_no, kind, raw in durable:
            print(f"  {filepath}:{line_no}  {kind} →  {raw}")
        print("\n  Name the behaviour or the durable output instead; the item and Git")
        print("  history carry the provenance.\n")

    # Cross-boundary check
    boundary_violations = []
    if args.files:
        for filepath in md_files:
            owning_project = find_sub_project_for(filepath, sub_projects)
            if owning_project is None:
                continue
            for line_no, raw, _resolved in check_cross_boundary(filepath, owning_project):
                boundary_violations.append((str(filepath.relative_to(REPO_ROOT)), line_no, raw, owning_project.name))
    else:
        for project_root in sub_projects:
            for md_file in project_root.rglob("*.md"):
                if any(part in ("node_modules", "dist", "build", ".output", ".next", ".vinxi",
                                "coverage", ".bun-cache", ".tanstack", "scratchpad", "agents")
                       for part in md_file.parts):
                    continue
                for line_no, raw, _resolved in check_cross_boundary(md_file, project_root):
                    boundary_violations.append((str(md_file.relative_to(REPO_ROOT)), line_no, raw, project_root.name))

    if boundary_violations:
        print(f"\nFound {len(boundary_violations)} boundary violation(s) "
              "(markdown links escaping a nested sub-project's root):\n")
        for filepath, line_no, raw, project in boundary_violations:
            print(f"  [{project}] {filepath}:{line_no}  →  {raw}")
        print("\n  A project with its own .memory/ must be self-contained: no markdown")
        print("  link from inside its substrate (.memory/, .work/, .research/) may escape")
        print("  its root, so it survives a standalone clone. Convert the link to inline")
        print("  content or drop it if it isn't needed standalone.\n")
    elif sub_projects and not args.files:
        project_names = ", ".join(sorted(p.name for p in sub_projects))
        print(f"All sub-project boundaries OK ({project_names}).")

    if broken or boundary_violations or durable:
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
