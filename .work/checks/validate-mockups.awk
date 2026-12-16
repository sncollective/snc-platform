function fail(category, message) {
    printf "[%s] %s\n", category, message
    failures++
}
function beneath_mockups(path,    rest, count, parts, component_index) {
    if (path !~ /^\.mockups\//) return 0
    rest = substr(path, 10)
    if (rest == "") return 0
    count = split(rest, parts, "/")
    for (component_index = 1; component_index <= count; component_index++) {
        if (parts[component_index] == "" || parts[component_index] == "." || parts[component_index] == "..")
            return 0
    }
    return 1
}
BEGIN {
    FS = "\t"
    empty_digest = "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"
}
$1 == "item_pins" {
    selected++
    path = $2
    kind = $3
    digest = $4
    if (kind != "file" && kind != "executable") {
        fail("artifact", path " is not a regular or executable mockup file")
        next
    }
    if (!beneath_mockups(path)) {
        fail("location", path " must resolve beneath .mockups/")
        next
    }
    if (digest == empty_digest) {
        fail("empty", path " is a 0-byte mockup artifact")
        next
    }
    files++
    lower = tolower(path)
    if (lower ~ /\.(png|jpg|jpeg|webp)$/) screenshots++
}
END {
    if (!selected) fail("selection", "mockups selects no files")
    if (selected && !files)
        fail("selection", "mockups selects no non-empty regular files beneath .mockups/")
    if (files && !screenshots)
        fail("screenshot", "mockups needs a non-empty .png, .jpg, .jpeg, or .webp captured screenshot")
    if (failures) exit 1
}
