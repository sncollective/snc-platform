---
kind: source
fetched: 2026-12-26T13:50:00Z
version: "OWASP ASVS 5.0.0 (git tag v5.0.0_release, release published 2025-05-30T09:35:31Z per GitHub API)"
source_url: https://raw.githubusercontent.com/OWASP/ASVS/v5.0.0_release/5.0/en/0x03-What-is-the-ASVS.md
status: active
provenance: source-direct
---

# OWASP ASVS 5.0.0 — framework text (scope, levels, assessment, changes from 4.x)

Raw Markdown files fetched via HTTP on 2026-12-26 UTC from the official repository pinned to
tag `v5.0.0_release` (the GitHub Releases API lists it as the latest non-"bleeding edge"
release; the `latest` release, published 2026-12-08, is titled "Bleeding Edge"). Files and the
line numbers cited below:

- `5.0/en/0x03-What-is-the-ASVS.md` (this card's `source_url`)
- `5.0/en/0x04-Assessment_and_Certification.md` at `https://raw.githubusercontent.com/OWASP/ASVS/v5.0.0_release/5.0/en/0x04-Assessment_and_Certification.md`
- `5.0/en/0x05-For-Users-Of-4.0.md` at `https://raw.githubusercontent.com/OWASP/ASVS/v5.0.0_release/5.0/en/0x05-For-Users-Of-4.0.md`
- `5.0/en/0x01-Frontispiece.md`, `5.0/en/0x02-Preface.md` and `README.md` under the same tag root

<span id="s1"></span>
> The latest stable version is version 5.0.0 (dated May 2025), which can be found:
>
> [...]
>
> The master branch of this repository will always be the "bleeding edge version" which might have in-progress changes or other edits open. The next release target will be a patch release, version **5.0.1**.

Scope: Verbatim from `README.md` at tag `v5.0.0_release` (HTTP 200, lines 40 and 47; the list of download links between them is elided). Establishes that 5.0.0 is the stable release and that `master` is a rolling, unreleased branch, so version-pinned citations are required; it does not say whether 5.0.1 has shipped (the Releases API showed no 5.0.1 release at fetch time).

<span id="s2"></span>
> The Application Security Verification Standard is a list of application security requirements that architects, developers, testers, security professionals, tool vendors, and consumers can use to define, build, test, and verify secure applications.

Scope: Verbatim from `0x01-Frontispiece.md` (lines 5 and 9; line 9 reads "Version 5.0.0, May 2025"). Establishes what the document is — a requirement list for applications — and its version/date; it is not a description of an organizational security program.

<span id="s3"></span>
> The scope of the ASVS is defined by its name: Application, Security, Verification, and Standard. It establishes which requirements are included or excluded, with the overarching goal of identifying the security principles that must be achieved. The scope also considers documentation requirements, which serve as the foundation for implementation requirements.
>
> There is no such thing as scope for attackers. Therefore, ASVS requirements should be evaluated alongside guidance for other aspects of the application lifecycle, including CI/CD processes, hosting, and operational activities.

Scope: Verbatim from `0x03-What-is-the-ASVS.md` (lines 9–11). Establishes that OWASP itself scopes ASVS to the application and positions it as complementary to, not a replacement for, lifecycle, hosting and operational guidance.

<span id="s4"></span>
> ASVS defines an "application" as the software product being developed, into which security controls must be integrated. ASVS does not prescribe development lifecycle activities or dictate how the application should be built via a CI/CD pipeline; instead, it specifies the security outcomes that must be achieved within the product itself.
>
> [...]
>
> Similarly, while the application is responsible for how it consumes input and produces output, if an external process interacts with the application or its data, it is considered out of scope for ASVS. For instance, backing up the application or its data is usually the responsibility of an external process and is not controlled by the application or its developers.

Scope: Verbatim from `0x03-What-is-the-ASVS.md` (lines 15 and 21; intervening lines 17–19 about WAFs, load balancers and DNS are elided). Establishes directly that CI/CD pipeline practice and application/data backup are outside ASVS's scope; it does not address whether other frameworks cover them.

<span id="s5"></span>
> The requirement must be verifiable, and the verification must result in a "fail" or "pass" decision.

Scope: Verbatim from `0x03-What-is-the-ASVS.md` (line 31, "Verification" subsection). Establishes the binary verification model every ASVS requirement must satisfy; it says nothing about who performs the verification or how often.

<span id="s6"></span>
> The ASVS defines three security verification levels, with each level increasing in depth and complexity. The general aim is for organizations to start with the first level to address the most critical security concerns, and then move up to the higher levels according to the organization and application needs. Levels may be presented as L1, L2, and L3 in the document and in requirement texts.
>
> Each ASVS level indicates the security requirements that are required to achieve from that level, with the higher remaining level requirements as recommendations.

Scope: Verbatim from `0x03-What-is-the-ASVS.md` (lines 73–75). Establishes the three-level structure and that levels are cumulative; it does not assign a level to any particular organization.

<span id="s7"></span>
> Levels are defined by priority-based evaluation of each requirement based on experience implementing and testing security requirements. The main focus is on comparing risk reduction with the effort to implement the requirement. Another key factor is to keep a low barrier to entry.

Scope: Verbatim from `0x03-What-is-the-ASVS.md` (line 81, "Level evaluation"). Establishes that OWASP's own leveling criterion is risk reduction weighed against implementation effort — the levels are themselves an effort-prioritization mechanism. It does not quantify effort for any requirement.

<span id="s8"></span>
> This level contains the minimum requirements to consider when securing an application and represents a critical starting point. This level contains around 20% of the ASVS requirements. The goal for this level is to have as few requirements as possible, to decrease the barrier to entry.

Scope: Verbatim from `0x03-What-is-the-ASVS.md` (line 91, "Level 1"). Establishes the intended size and role of Level 1; the percentage is OWASP's own and is measured against the release CSV in the companion card.

<span id="s9"></span>
> Level 1 is not necessarily penetration testable by an external tester without internal access to documentation or code (such as "black box" testing), although the lower number of requirements should make it easier to verify.

Scope: Verbatim from `0x03-What-is-the-ASVS.md` (line 97). Establishes that even Level 1 presumes access to documentation or code for verification.

<span id="s10"></span>
> Most applications should be striving to achieve this level of security. Around 50% of the requirements in the ASVS are L2 meaning that an application needs to implement around 70% of the requirements in the ASVS (all of the L1 and L2 requirements) in order to comply with L2.

Scope: Verbatim from `0x03-What-is-the-ASVS.md` (line 101, "Level 2"). Establishes OWASP's stated target level for most applications and the cumulative size of L2.

<span id="s11"></span>
> This level should be the goal for applications looking to demonstrate the highest levels of security and provides the final ~30% of requirements to comply with.
>
> Requirements in this section are generally either defense-in-depth mechanisms or other useful but hard-to-implement controls.

Scope: Verbatim from `0x03-What-is-the-ASVS.md` (lines 107–109, "Level 3"). Establishes the role of Level 3 as defense-in-depth and harder-to-implement controls.

<span id="s12"></span>
> The priority-based levels are intended to provide a reflection of the application security maturity of the organization and the application. Rather than the ASVS prescriptively stating what level an application should be at, an organization should analyze its risks and decide what level it believes it should be at, depending on the sensitivity of the application and of course, the expectations of the application's users.
>
> For example, an early-stage startup that is only collecting limited sensitive data may decide to focus on Level 1 for its initial security goals, but a bank may have difficulty justifying anything less than Level 3 to its customers for its online banking application.

Scope: Verbatim from `0x03-What-is-the-ASVS.md` (lines 113–115, "Which level to achieve"). Establishes that level selection is a risk decision left to the organization, with OWASP's own small-organization example; it does not classify any particular platform's sensitivity.

<span id="s13"></span>
> Ideally, each organization should create its own tailored ASVS, omitting irrelevant sections (e.g., GraphQL, WebSockets, SOAP, if unused). Forking should start with ASVS Level 1 as a baseline, advancing to Levels 2 or 3 based on the application’s risk.

Scope: Verbatim from `0x03-What-is-the-ASVS.md` (line 165, "Forking the ASVS"). Establishes that tailoring (omitting inapplicable chapters) is sanctioned and that the recommended adoption path starts at Level 1.

<span id="s14"></span>
> The ASVS is designed to be highly testable. Some verifications will be technical where as other requirements (such as the architectural and documentation requirements) may require documentation or architecture review. By building unit and integration tests that test and fuzz for specific and relevant abuse cases related to the requirements that are verifiable by technical means, it should be easier to check that these controls are operating correctly on each build.

Scope: Verbatim from `0x03-What-is-the-ASVS.md` (line 181, "As a Guide for Automated Unit and Integration Tests"; the remaining sentences of the line give test examples and are elided). Establishes that ASVS is designed to be verified partly through the adopter's own unit/integration test suite on each build, and that documentation requirements need review rather than automated tests.

<span id="s15"></span>
> The ASVS is a great framework to help with secure software procurement or procurement of custom development services. The buyer can simply set a requirement that the software they wish to procure must be developed at ASVS level X, and request that the seller proves that the software satisfies ASVS level X.

Scope: Verbatim from `0x03-What-is-the-ASVS.md` (lines 188–189, "As a Framework for Guiding the Procurement of Secure Software"). Establishes that ASVS can be used as a procurement contract term without any certifying body; it does not describe how commonly this occurs.

<span id="s16"></span>
> OWASP, as a vendor-neutral nonprofit, does not certify any vendors, verifiers, or software. Any assurance, trust mark, or certification claiming ASVS compliance is not officially endorsed by OWASP, so organizations should be cautious of third-party claims of ASVS certification.

Scope: Verbatim from `0x04-Assessment_and_Certification.md` (line 5). Establishes that there is no official ASVS certification or trust mark, in contrast to attestation-based schemes; it says nothing about those other schemes.

<span id="s17"></span>
> Aside from penetration testing (using valid credentials to get full application coverage), verifying ASVS requirements may require access to documentation, source code, configuration, and the people involved in the development process. Especially for verifying L2 and L3 requirements. It is standard practice to provide robust evidence of findings with detailed documentation, which may include work papers, screenshots, scripts, and testing logs. Merely running an automated tool without thorough testing is insufficient for certification, as each requirement must be verifiably tested.

Scope: Verbatim from `0x04-Assessment_and_Certification.md` (line 27, "Verification Mechanisms"). Establishes what credible verification requires (access plus retained evidence) and that tool-only scanning is insufficient.

<span id="s18"></span>
> Whilst this may provide coverage of some of the more basic and straightforward technical requirements such as those relating to output encoding or sanitiation, it is critical to note that these tools will be unable entirely to verify many of the more complicated ASVS requirements or those that relate to business logic and access control.

Scope: Verbatim from `0x04-Assessment_and_Certification.md` (line 35, "The Role of Automated Security Testing Tools"). Establishes OWASP's stated limit of DAST/SAST tools for business-logic and access-control requirements. Line 39 of the same file adds: "In summary, testable using automation != running an off the shelf tool."

<span id="s19"></span>
> Testing without access to necessary additional information is an inefficient and ineffective mechanism for security verification, as it misses out on the possibility of reviewing the source, identifying threats and missing controls, and performing a far more thorough test in a shorter timeframe.
>
> It is strongly encouraged to perform documentation or source code-led (hybrid) penetration testing, which have full access to the application developers and the application's documentation, rather than traditional penetration tests. This will certainly be necessary in order to verify many of the ASVS requirements.

Scope: Verbatim from `0x04-Assessment_and_Certification.md` (lines 45–47, "The Role of Penetration Testing"). Establishes OWASP's position that source- and documentation-led testing is more efficient than black-box testing; "shorter timeframe" is qualitative, with no measurement given.

<span id="s20"></span>
> Version 4.x described the levels as L1 ("Minimum"), L2 ("Standard"), and L3 ("Advanced"), with the implication that all applications handling sensitive data should meet at least L2.

Scope: Verbatim from `0x05-For-Users-Of-4.0.md` (line 68, "Rethinking Level Definitions"). Establishes the 4.x level semantics that 5.0 deliberately changed; any material still describing "L1 = Minimum, L2 = Standard" reflects the superseded 4.x model.

<span id="s21"></span>
> Feedback indicated that the large number of Level 1 requirements (~120), combined with its designation as the "minimum" level that is not good enough for most applications, discouraged adoption. Version 5.0 aims to lower this barrier by defining Level 1 primarily around first-layer defense requirements, resulting in clearer and fewer requirements at that level. To demonstrate this numerically, in v4.0.3 there were 128 L1 requirements out of a total of 278 requirements, representing 46%. In 5.0.0 there are 70 L1 requirements out of a total of 345 requirements, representing 20%.

Scope: Verbatim from `0x05-For-Users-Of-4.0.md` (line 76, "Easier Entry Level"). Establishes the stated motivation for shrinking Level 1 and the 4.0.3→5.0.0 counts in the same units (requirements per level, same release series); the 5.0.0 figures are independently reproduced from the release CSV in the companion card.

<span id="s22"></span>
> Major release - Full reorganization, almost everything may have changed, including requirement numbers. Reevaluation for compliance will be necessary (for example, 4.0.3 -> 5.0.0).
>
> [...]
>
> Direct mappings to other standards have been removed from the main body of the standard. The aim is to prepare a mapping with the OWASP Common Requirement Enumeration (CRE) project, which in turn will link ASVS to a range of OWASP projects and external standards.

Scope: Verbatim from `0x03-What-is-the-ASVS.md` (line 129, "Release strategy") and `0x05-For-Users-Of-4.0.md` (line 52, "Removal of Direct Mappings to Other Standards"; line 54 adds "Direct mappings to CWE and NIST are no longer maintained"). Establishes that 4.0.3 requirement numbers and its NIST/CWE cross-references do not carry into 5.0.0, so any ASVS-to-NIST or ASVS-to-AICPA mapping is the adopter's own work.

<span id="s23"></span>
> * Updated Levels: While ASVS retains its three-tier model, the level definitions have evolved to make the ASVS easier to adopt. Level 1 is designed as the initial step to adopting the ASVS, providing the first layer of defense. Level 2 represents a comprehensive view of standard security practices, and Level 3 addresses advanced, high-assurance requirements.

Scope: Verbatim from `0x02-Preface.md` (line 21). Establishes the release preface's description of Level 1 as the initial adoption step and of Levels 2 and 3; it complements, rather than replaces, the fuller level-selection guidance in spans 8 and 12.
