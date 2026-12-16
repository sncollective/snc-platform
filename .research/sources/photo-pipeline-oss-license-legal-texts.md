---
kind: source
fetched: 2026-12-16T17:06:00Z
version: "Primary FSF GPL FAQ, AGPL-3.0 legal text, and CC BY-NC 4.0 legal code fetched 2026-12-16"
source_url: https://www.gnu.org/licenses/gpl-faq.html
status: active
---

# Primary License Legal Texts: GPL Output Rule, AGPL §13, and CC BY-NC 4.0

Direct raw-file verification fetched via HTTP on 2026-12-16 UTC from `gnu.org` and `creativecommons.org`.

<span id="s1"></span>
> Is there some way that I can GPL the output people get from use of my program? For example, if my program is used to develop hardware designs, can I require that these designs must be free?
>
> In general this is legally impossible; copyright law does not give you any say in the use of the output people make from their data using your program. If the user uses your program to enter or convert her own data, the copyright on the output belongs to her, not you. More generally, when a program translates its input into some other form, the copyright status of the output inherits that of the input it was generated from.

Scope: Verbatim from `https://www.gnu.org/licenses/gpl-faq.html#GPLOutput` (HTTP 200). Establishes FSF's primary guidance that outputs generated from a user's own data by a GPL program (such as PNG files emitted by `didder` or `gimp-console`) do not inherit the GPL unless substantial copyrighted portions of the program itself are copied into the output.

<span id="s2"></span>
> 13. Remote Network Interaction; Use with the GNU General Public License.
>
> Notwithstanding any other provision of this License, if you modify the Program, your modified version must prominently offer all users interacting with it remotely through a computer network (if your version

Scope: Verbatim from `https://www.gnu.org/licenses/agpl-3.0.txt` (HTTP 200, lines 540–544). Establishes the primary AGPL-3.0 §13 remote-network source-disclosure obligation triggered when a modified AGPL-3.0 program interacts with remote users over a network.

<span id="s3"></span>
> i. NonCommercial means not primarily intended for or directed towards commercial advantage or monetary compensation.

Scope: Verbatim from `https://creativecommons.org/licenses/by-nc/4.0/legalcode.txt` (HTTP 200, lines 116–117). Establishes that CC BY-NC 4.0 restricts commercial intent/use itself rather than only redistribution, governing exclusion of CC BY-NC assets/weights even in internal commercial pipelines.
