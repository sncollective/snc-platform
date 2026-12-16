function fail(tag, message) {
    printf "[%s] %s\n", tag, message
    failures++
}
# An ATX heading outside fenced code: its level, or 0 when the line is not a
# heading. Up to three leading spaces and closing hashes are not the title.
function level_of(line,    text, width, rest) {
    title = ""
    text = line
    for (width = 0; width < 3 && substr(text, 1, 1) == " "; width++)
        text = substr(text, 2)
    if (substr(text, 1, 1) != "#") return 0
    width = 1
    while (substr(text, width, 1) == "#") width++
    width--
    if (width > 6) return 0
    rest = substr(text, width + 1)
    if (rest != "" && substr(rest, 1, 1) != " " && substr(rest, 1, 1) != "\t")
        return 0
    sub(/^[ \t]+/, "", rest)
    sub(/[ \t]+#+[ \t\r]*$/, "", rest)
    sub(/[ \t\r]+$/, "", rest)
    title = rest
    return width
}
# One synthesis passes when it holds exactly one `## <section>` heading whose
# body, outside fenced code, has a non-blank line before the next heading of
# level one or two or the end of the file.
function check(file,    line, text, width, indent, marker, character, fenced, fence_character, level, in_section, content, count) {
    fenced = 0
    fence_character = ""
    in_section = 0
    content = 0
    count = 0
    while ((getline line < file) > 0) {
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
        if (fenced) continue
        level = level_of(line)
        if (level == 2 && title == section) {
            if (in_section && !content)
                fail(tag, file " has an empty ## " section " section")
            in_section = 1
            content = 0
            count++
        } else if (level > 0) {
            if (level <= 2 && in_section && !content)
                fail(tag, file " has an empty ## " section " section")
            if (level <= 2) in_section = 0
            if (in_section && line ~ /[^ \t\r]/) content = 1
        } else if (in_section && line ~ /[^ \t\r]/) {
            content = 1
        }
    }
    close(file)
    if (in_section && !content)
        fail(tag, file " has an empty ## " section " section")
    if (!count) fail(tag, file " has no ## " section " heading")
    if (count > 1) fail(tag, file " has " count " ## " section " headings; keep one")
}
BEGIN {
    FS = "\t"
    section = "Contradictions"
    tag = "contradiction"
}
$1 == "item_pins" {
    selected++
    if ($3 != "file" && $3 != "executable") {
        fail(tag, $2 " is not a regular artifact file")
        next
    }
    if ($2 ~ /^\.research\/studies\/[^\/]+\.md$/) syntheses[++synthesis_count] = $2
}
END {
    if (!selected) fail(tag, "artifacts selects no files")
    if (!synthesis_count)
        fail(tag, "artifacts pins no .research/studies/<slug>.md synthesis")
    for (synthesis_index = 1; synthesis_index <= synthesis_count; synthesis_index++)
        check(syntheses[synthesis_index])
    if (failures) exit 1
}
