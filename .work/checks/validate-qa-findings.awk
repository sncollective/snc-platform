function trim(value) {
    sub(/^[ \t\r\n]+/, "", value)
    sub(/[ \t\r\n]+$/, "", value)
    return value
}
function fail(tag, message) {
    printf "[%s] %s\n", tag, message
    failures++
}
# Return an ATX heading's level and leave its normalized title in heading_title.
function level_of(line,    text, width, rest) {
    heading_title = ""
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
    heading_title = rest
    return width
}
function empty_yaml(value,    single) {
    value = trim(value)
    sub(/[ \t]+#.*$/, "", value)
    value = trim(value)
    single = sprintf("%c", 39)
    return value == "" || value == "null" || value == "~" ||
        value ~ /^\[[ \t]*\]$/ || value == "\"\"" ||
        value == single single
}
function check_item(    line, line_number, frontmatter, in_stories, value, text, indent, marker, character, width, fenced, fence_character, level, in_charter, in_findings, active, active_index, subsection_index) {
    while ((getline line < item_path) > 0) {
        line_number++
        sub(/\r$/, "", line)
        if (line_number == 1 && line == "---") {
            frontmatter = 1
            continue
        }
        if (frontmatter == 1) {
            if (line == "---") {
                frontmatter = 2
                in_stories = 0
                continue
            }
            if (in_stories && line ~ /^[ \t]+-[ \t]*/) {
                value = line
                sub(/^[ \t]+-[ \t]*/, "", value)
                if (!empty_yaml(value)) stories_authored = 1
                continue
            }
            if (line ~ /^[A-Za-z_][A-Za-z0-9_-]*:/)
                in_stories = 0
            if (line ~ /^stories:/) {
                value = line
                sub(/^stories:[ \t]*/, "", value)
                if (!empty_yaml(value)) stories_authored = 1
                else in_stories = 1
            }
            continue
        }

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
        if (level == 2 && heading_title == "Charter") {
            charter_count++
            in_charter = 1
            in_findings = 0
            active = ""
            continue
        }
        if (level == 2 && heading_title == "Findings") {
            findings_count++
            in_findings = 1
            in_charter = 0
            active = ""
            continue
        }
        if (level > 0 && level <= 2) {
            in_charter = 0
            in_findings = 0
            active = ""
        }
        if (in_findings && level == 3 &&
            (heading_title == "Test gaps" || heading_title == "Verified clean")) {
            active = heading_title
            if (active == "Test gaps") {
                gaps_count++
                active_index = gaps_count
            } else {
                clean_count++
                active_index = clean_count
            }
            continue
        }
        if (level == 3) active = ""
        if (line ~ /[^ \t\r]/) {
            if (in_charter) charter_content = 1
            if (in_findings) findings_content = 1
            if (active == "Test gaps") gaps_content[active_index] = 1
            if (active == "Verified clean") clean_content[active_index] = 1
        }
    }
    if (line_number == 0) {
        fail("item", "NEXTUP_ITEM_PATH is missing or unreadable")
        close(item_path)
        return
    }
    close(item_path)
    if (charter_count != 1)
        fail("section", "item needs exactly one ## Charter section")
    if (!charter_content) fail("section", "## Charter has an empty body")
    if (findings_count != 1)
        fail("section", "item needs exactly one ## Findings section")
    if (!findings_content) fail("section", "## Findings has an empty body")
    if (gaps_count != 1)
        fail("subsection", "## Findings needs exactly one ### Test gaps subsection")
    if (clean_count != 1)
        fail("subsection", "## Findings needs exactly one ### Verified clean subsection")
    for (subsection_index = 1; subsection_index <= gaps_count; subsection_index++)
        if (!gaps_content[subsection_index])
            fail("subsection", "### Test gaps has an empty body")
    for (subsection_index = 1; subsection_index <= clean_count; subsection_index++)
        if (!clean_content[subsection_index])
            fail("subsection", "### Verified clean has an empty body")
}
BEGIN {
    FS = "\t"
    item_path = ENVIRON["NEXTUP_ITEM_PATH"]
    empty_digest = "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"
}
$1 == "sections" && ($2 == "Charter" || $2 == "Findings") {
    selected_sections[$2]++
}
$1 == "item_pins" {
    pins++
    if ($3 != "file" && $3 != "executable")
        fail("stories", $2 " is not a regular or executable story file")
    if ($4 == empty_digest)
        fail("stories", $2 " is a 0-byte story file")
}
END {
    if (item_path == "") fail("item", "NEXTUP_ITEM_PATH is not set")
    if (selected_sections["Charter"] != 1)
        fail("subject", "sections must select Charter exactly once")
    if (selected_sections["Findings"] != 1)
        fail("subject", "sections must select Findings exactly once")
    if (item_path != "") check_item()
    if (stories_authored && pins == 0)
        fail("stories", "authored stories selects no files")
    if (failures) exit 1
}
