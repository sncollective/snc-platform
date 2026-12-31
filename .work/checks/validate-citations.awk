function trim(value) {
    sub(/^[ \t\r\n]+/, "", value)
    sub(/[ \t\r\n]+$/, "", value)
    return value
}
function fail(tag, message) {
    printf "[%s] %s\n", tag, message
    failures++
}
function directory(path,    parent) {
    parent = path
    if (!sub(/\/[^\/]*$/, "", parent)) return "."
    return parent
}
function resolve(artifact, target,    combined, count, parts, part_index, depth, stack, result) {
    if (target ~ /^\//) return ""
    if (target ~ /^\.research\//) combined = target
    else combined = directory(artifact) "/" target
    count = split(combined, parts, "/")
    depth = 0
    for (part_index = 1; part_index <= count; part_index++) {
        if (parts[part_index] == "" || parts[part_index] == ".") continue
        if (parts[part_index] == "..") {
            if (depth == 0) return ""
            depth--
        } else stack[++depth] = parts[part_index]
    }
    result = ""
    for (part_index = 1; part_index <= depth; part_index++)
        result = result (part_index > 1 ? "/" : "") stack[part_index]
    return result
}
function links(line, artifact,    rest, start, finish, target, address, count, path, fragment, key) {
    rest = line
    while ((start = index(rest, "](")) > 0) {
        rest = substr(rest, start + 2)
        finish = index(rest, ")")
        if (finish == 0) return
        target = trim(substr(rest, 1, finish - 1))
        rest = substr(rest, finish + 1)
        if (substr(target, 1, 1) == "<") {
            finish = index(target, ">")
            if (finish > 0) target = substr(target, 2, finish - 2)
        } else sub(/[ \t].*$/, "", target)
        if (target !~ /\.md(#|$)/) continue
        count = split(target, address, "#")
        path = resolve(artifact, address[1])
        if (path == "" && target ~ /(^|\/)\.research\/studies\//) {
            fail("primary-source", artifact " links to an unusable synthesis path; cite a source card span")
            continue
        }
        if (path == "" && target ~ /(^|\/)\.research\/sources\//) {
            fail("grounding", artifact " has an unusable source-card path")
            continue
        }
        if (path ~ /^\.research\/studies\/.+\.md$/) {
            fail("primary-source", artifact " links to synthesis " path "; cite a source card span")
            continue
        }
        if (path !~ /^\.research\/sources\/[^\/]+\.md$/) continue
        if (count != 2 || address[2] !~ /^s[1-9][0-9]*$/) {
            fail("grounding", artifact " must cite " path "#s<N>")
            continue
        }
        fragment = address[2]
        key = path "#" fragment
        citations++
        if (!seen[key]++) {
            cited_paths[++cited] = path
            cited_fragments[cited] = fragment
        }
    }
}
function validate_source(path, fragment,    line, state, key, value, kind, fetched, published, version, edition, span_mode, span_mode_reason, access, source_url, source_path, status, anchor, pattern, single, quote, finish) {
    state = 0
    kind = fetched = published = version = edition = span_mode = span_mode_reason = access = source_url = source_path = status = ""
    anchor = 0
    if ((getline line < path) <= 0) {
        fail("grounding", "source card " path " is missing or unreadable")
        close(path)
        return
    }
    if (line == "---") {
        state = 1
        while ((getline line < path) > 0) {
            if (line == "---") {
                state = 2
                break
            }
            if (line !~ /^[A-Za-z_][A-Za-z0-9_-]*:/) continue
            key = line
            sub(/:.*/, "", key)
            value = trim(line)
            sub(/^[^:]*:[ \t]*/, "", value)
            single = sprintf("%c", 39)
            if (substr(value, 1, 1) == "\"" || substr(value, 1, 1) == single) {
                quote = substr(value, 1, 1)
                value = substr(value, 2)
                finish = index(value, quote)
                if (finish > 0) value = substr(value, 1, finish - 1)
            } else {
                sub(/[ \t]#.*$/, "", value)
                value = trim(value)
            }
            if (key == "kind") kind = value
            else if (key == "fetched") fetched = value
            else if (key == "published") published = value
            else if (key == "version") version = value
            else if (key == "edition") edition = value
            else if (key == "span_mode") span_mode = value
            else if (key == "span_mode_reason") span_mode_reason = value
            else if (key == "access") access = value
            else if (key == "source_url") source_url = value
            else if (key == "source_path") source_path = value
            else if (key == "status") status = tolower(value)
        }
    }
    pattern = "(^|[ \t<])(id|name)[ \t]*=[ \t]*\"" fragment "\""
    while ((getline line < path) > 0) if (line ~ pattern) anchor = 1
    close(path)
    if (state != 2 || kind != "source")
        fail("primary-source", path " needs frontmatter with kind: source")
    if (fetched == "" || (published == "" && version == "" && edition == ""))
        fail("freshness", path " needs fetched and published, version, or edition metadata")
    if (source_url == "" && source_path == "")
        fail("primary-source", path " needs source_url or source_path metadata")
    if (span_mode != "" && span_mode != "verbatim" && span_mode != "paraphrase" && span_mode != "clean-room" && span_mode != "pii-redacted")
        fail("grounding", path " has unknown span_mode " span_mode)
    if (span_mode != "" && span_mode != "verbatim" && span_mode_reason == "")
        fail("grounding", path " needs span_mode_reason when span_mode is " span_mode)
    if (access != "" && access != "full" && access != "partial" && access != "abstract-only" && access != "metadata-only")
        fail("grounding", path " has unknown access " access)
    if (status == "superseded" || status == "retracted")
        fail("freshness", path " is " status)
    if (!anchor) fail("grounding", path " has no anchor for #" fragment)
}
BEGIN {
    FS = "\t"
    mode = (ENVIRON["CAMPAIGN"] == "1" ? "campaign" : "study")
}
$1 == "item_pins" {
    selected++
    if ($3 != "file" && $3 != "executable") {
        fail("grounding", $2 " is not a regular artifact file")
        next
    }
    artifacts[++artifact_count] = $2
}
END {
    if (!selected) fail("grounding", mode " artifacts selects no files")
    for (artifact_index = 1; artifact_index <= artifact_count; artifact_index++) {
        artifact = artifacts[artifact_index]
        citations_before = citations
        fenced = 0
        fence_character = ""
        while ((getline line < artifact) > 0) {
            text = line
            for (indent = 0; indent < 3 && substr(text, 1, 1) == " "; indent++)
                text = substr(text, 2)
            marker = substr(text, 1, 3)
            if (marker == "```" || marker == "~~~") {
                character = substr(marker, 1, 1)
                width = 0
                while (substr(text, width + 1, 1) == character) width++
                if (!fenced) {
                    fenced = width
                    fence_character = character
                } else if (character == fence_character && width >= fenced) {
                    fenced = 0
                    fence_character = ""
                }
                continue
            }
            if (!fenced) links(line, artifact)
        }
        close(artifact)
        if (citations == citations_before)
            fail("grounding", artifact " contains no clickable sources/<handle>.md#s<N> citation")
    }
    for (citation = 1; citation <= cited; citation++)
        validate_source(cited_paths[citation], cited_fragments[citation])
    if (failures) exit 1
}
