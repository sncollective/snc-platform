---
kind: source
fetched: 2026-12-11T00:58:54Z
version: "GIMP 3 & GNOME/gegl license summaries (retrieved via search 2026-12-11)"
source_url: https://gitlab.gnome.org/GNOME/gegl
status: active
---

# GIMP 3 and GEGL — Application (`GPL-3.0-or-later`) vs. Library/Operations (`LGPL-3.0-or-later` / `GPL-3.0-or-later`)

Retrieval note: Batch search grounding retrieved on 2026-12-11 UTC across `gimp.org`, `gitlab.gnome.org` (`GNOME/gegl`), `gnu.org`, and Linux distribution package metadata (`fedoraproject.org`, `opensuse.org`, `archlinux.org`).

<span id="s1"></span>
> [Search-retrieved summary — GIMP & GNOME GEGL documentation (`gimp.org`, `gnome.org`, `archlinux.org`)]: GIMP (GNU Image Manipulation Program, including the GIMP 3.x series) is licensed as a complete application under the GNU General Public License version 3.0 or later (`GPL-3.0-or-later`). Its core image-processing graph library, `libgegl` (GEGL, Generic Graphics Library), is licensed under the GNU Lesser General Public License version 3.0 or later (`LGPL-3.0-or-later`), allowing applications to link dynamically against the library without inheriting GPL copyleft on their own application code, provided modifications to GEGL itself remain under LGPL.

Scope: Establishes the baseline GIMP 3 (`GPL-3.0-or-later`) vs. core `libgegl` (`LGPL-3.0-or-later`) licensing split.

<span id="s2"></span>
> [Search-retrieved summary — GNOME GEGL & distro packaging (`gnome.org`, `fedoraproject.org`, `opensuse.org`)]: Within the `GNOME/gegl` source tree, while the core `libgegl` framework is `LGPL-3.0-or-later`, individual processing operations and modules (including GPL-licensed operation subdirectories) carry `GPL-3.0-or-later` terms, causing Linux distributions such as Fedora and openSUSE to track the complete GEGL package collectively as `LGPLv3+ and GPLv3+`. Statically linking or directly incorporating GPL-licensed GEGL operations in a distributed application triggers `GPL-3.0-or-later` obligations for the combined work.

Scope: Establishes that bundling GEGL operations wholesale cannot be assumed to be pure LGPL; operation-level license auditing is required before distributing a non-GPL app linked to GEGL operations.
