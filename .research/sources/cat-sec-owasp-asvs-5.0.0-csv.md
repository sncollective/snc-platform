---
kind: source
fetched: 2026-12-27T21:19:51Z
version: "OWASP Application Security Verification Standard 5.0.0 — official release CSV at repository path 5.0/docs_en/OWASP_Application_Security_Verification_Standard_5.0.0_en.csv (git blob 4b643b43f1bc9f126745b69b465bc5436dff9e4fa19a54960d58570ab6794675, identical on branch v5.0.0 and tag v5.0.0_release; sha256 98c8fe911b9edb403af8ee05d3ce8201ecac2659e313b053890a62847cdcf680)"
source_url: https://raw.githubusercontent.com/OWASP/ASVS/v5.0.0/5.0/docs_en/OWASP_Application_Security_Verification_Standard_5.0.0_en.csv
status: active
provenance: source-direct
---

# OWASP ASVS 5.0.0 — the official release CSV (all 345 requirements)

The CSV named in the study was fetched via HTTP on 2026-12-27 UTC (HTTP 200, 105,100 bytes, 347 physical lines: one header, 345 data rows, one trailing empty line). Rows below are quoted exactly as they stand in the file, so a quoted line is the raw CSV record including its quoting.

**Which ref is pinned.** The fetched URL names `v5.0.0`. Per the GitHub API on the same day, `v5.0.0` is a *branch* (head commit `c0930bfd`, 2026-12-02, "Add ASVS 5.0.0 Traditional Chinese translation metadata (#3465) (#3466)"), whereas the release *tag* is `v5.0.0_release` (commit `5cf9b032`, 2025-05-30, "🎉🎉🎉 Publish ASVS v5.0.0!!! 🎉🎉🎉 (#3151)"). The CSV blob served from both refs carries the same ETag (`4b643b43…`), so the file content is identical; a durable pin should name the tag or the blob, not the branch. The GitHub release asset of the same name (105,446 bytes) differs only by CRLF line endings (346 extra bytes); parsed rows are identical.

Columns: `chapter_id,chapter_name,section_id,section_name,req_id,req_description,L`.

<span id="s1"></span>
> chapter_id,chapter_name,section_id,section_name,req_id,req_description,L

Scope: Header row of the fetched CSV, verbatim (line 1). Establishes the seven columns; `L` carries the verification level 1, 2 or 3 for every requirement.

<span id="s2"></span>
> V1,Encoding and Sanitization,V1.1,Encoding and Sanitization Architecture,V1.1.1,"Verify that input is decoded or unescaped into a canonical form only once, it is only decoded when encoded data in that form is expected, and that this is done before processing the input further, for example it is not performed after input validation or sanitization.",2
> V1,Encoding and Sanitization,V1.2,Injection Prevention,V1.2.1,"Verify that output encoding for an HTTP response, HTML document, or XML document is relevant for the context required, such as encoding the relevant characters for HTML elements, HTML attributes, HTML comments, CSS, or HTTP header fields, to avoid changing the message or document structure.",1
> V1,Encoding and Sanitization,V1.3,Sanitization,V1.3.1,Verify that all untrusted HTML input from WYSIWYG editors or similar is sanitized using a well-known and secure HTML sanitization library or framework feature.,1
> V1,Encoding and Sanitization,V1.4,"Memory, String, and Unmanaged Code",V1.4.1,"Verify that the application uses memory-safe string, safer memory copy and pointer arithmetic to detect or prevent stack, buffer, or heap overflows.",2
> V1,Encoding and Sanitization,V1.5,Safe Deserialization,V1.5.1,Verify that the application configures XML parsers to use a restrictive configuration and that unsafe features such as resolving external entities are disabled to prevent XML eXternal Entity (XXE) attacks.,1

Scope: Verbatim CSV rows: the first requirement of each of chapter V1 (Encoding and Sanitization)'s 5 sections, in file order. Grounds the chapter and section names as printed and one requirement per section; the complete 30 rows of this chapter (L1/L2/L3 = 8/19/3) are rendered in the study's Appendix A from the same file.

<span id="s3"></span>
> V2,Validation and Business Logic,V2.1,Validation and Business Logic Documentation,V2.1.1,"Verify that the application's documentation defines input validation rules for how to check the validity of data items against an expected structure. This could be common data formats such as credit card numbers, email addresses, telephone numbers, or it could be an internal data format.",1
> V2,Validation and Business Logic,V2.2,Input Validation,V2.2.1,"Verify that input is validated to enforce business or functional expectations for that input. This should either use positive validation against an allow list of values, patterns, and ranges, or be based on comparing the input to an expected structure and logical limits according to predefined rules. For L1, this can focus on input which is used to make specific business or security decisions. For L2 and up, this should apply to all input.",1
> V2,Validation and Business Logic,V2.3,Business Logic Security,V2.3.1,Verify that the application will only process business logic flows for the same user in the expected sequential step order and without skipping steps.,1
> V2,Validation and Business Logic,V2.4,Anti-automation,V2.4.1,"Verify that anti-automation controls are in place to protect against excessive calls to application functions that could lead to data exfiltration, garbage-data creation, quota exhaustion, rate-limit breaches, denial-of-service, or overuse of costly resources.",2

Scope: Verbatim CSV rows: the first requirement of each of chapter V2 (Validation and Business Logic)'s 4 sections, in file order. Grounds the chapter and section names as printed and one requirement per section; the complete 13 rows of this chapter (L1/L2/L3 = 4/7/2) are rendered in the study's Appendix A from the same file.

<span id="s4"></span>
> V3,Web Frontend Security,V3.1,Web Frontend Security Documentation,V3.1.1,"Verify that application documentation states the expected security features that browsers using the application must support (such as HTTPS, HTTP Strict Transport Security (HSTS), Content Security Policy (CSP), and other relevant HTTP security mechanisms). It must also define how the application must behave when some of these features are not available (such as warning the user or blocking access).",3
> V3,Web Frontend Security,V3.2,Unintended Content Interpretation,V3.2.1,"Verify that security controls are in place to prevent browsers from rendering content or functionality in HTTP responses in an incorrect context (e.g., when an API, a user-uploaded file or other resource is requested directly). Possible controls could include: not serving the content unless HTTP request header fields (such as Sec-Fetch-\*) indicate it is the correct context, using the sandbox directive of the Content-Security-Policy header field or using the attachment disposition type in the Content-Disposition header field.",1
> V3,Web Frontend Security,V3.3,Cookie Setup,V3.3.1,"Verify that cookies have the 'Secure' attribute set, and if the '\__Host-' prefix is not used for the cookie name, the '__Secure-' prefix must be used for the cookie name.",1
> V3,Web Frontend Security,V3.4,Browser Security Mechanism Headers,V3.4.1,"Verify that a Strict-Transport-Security header field is included on all responses to enforce an HTTP Strict Transport Security (HSTS) policy. A maximum age of at least 1 year must be defined, and for L2 and up, the policy must apply to all subdomains as well.",1
> V3,Web Frontend Security,V3.5,Browser Origin Separation,V3.5.1,"Verify that, if the application does not rely on the CORS preflight mechanism to prevent disallowed cross-origin requests to use sensitive functionality, these requests are validated to ensure they originate from the application itself. This may be done by using and validating anti-forgery tokens or requiring extra HTTP header fields that are not CORS-safelisted request-header fields. This is to defend against browser-based request forgery attacks, commonly known as cross-site request forgery (CSRF).",1
> V3,Web Frontend Security,V3.6,External Resource Integrity,V3.6.1,"Verify that client-side assets, such as JavaScript libraries, CSS, or web fonts, are only hosted externally (e.g., on a Content Delivery Network) if the resource is static and versioned and Subresource Integrity (SRI) is used to validate the integrity of the asset. If this is not possible, there should be a documented security decision to justify this for each resource.",3
> V3,Web Frontend Security,V3.7,Other Browser Security Considerations,V3.7.1,"Verify that the application only uses client-side technologies which are still supported and considered secure. Examples of technologies which do not meet this requirement include NSAPI plugins, Flash, Shockwave, ActiveX, Silverlight, NACL, or client-side Java applets.",2

Scope: Verbatim CSV rows: the first requirement of each of chapter V3 (Web Frontend Security)'s 7 sections, in file order. Grounds the chapter and section names as printed and one requirement per section; the complete 31 rows of this chapter (L1/L2/L3 = 8/11/12) are rendered in the study's Appendix A from the same file.

<span id="s5"></span>
> V4,API and Web Service,V4.1,Generic Web Service Security,V4.1.1,"Verify that every HTTP response with a message body contains a Content-Type header field that matches the actual content of the response, including the charset parameter to specify safe character encoding (e.g., UTF-8, ISO-8859-1) according to IANA Media Types, such as ""text/"", ""/+xml"" and ""/xml"".",1
> V4,API and Web Service,V4.2,HTTP Message Structure Validation,V4.2.1,"Verify that all application components (including load balancers, firewalls, and application servers) determine boundaries of incoming HTTP messages using the appropriate mechanism for the HTTP version to prevent HTTP request smuggling. In HTTP/1.x, if a Transfer-Encoding header field is present, the Content-Length header must be ignored per RFC 2616. When using HTTP/2 or HTTP/3, if a Content-Length header field is present, the receiver must ensure that it is consistent with the length of the DATA frames.",2
> V4,API and Web Service,V4.3,GraphQL,V4.3.1,"Verify that a query allowlist, depth limiting, amount limiting, or query cost analysis is used to prevent GraphQL or data layer expression Denial of Service (DoS) as a result of expensive, nested queries.",2
> V4,API and Web Service,V4.4,WebSocket,V4.4.1,Verify that WebSocket over TLS (WSS) is used for all WebSocket connections.,1

Scope: Verbatim CSV rows: the first requirement of each of chapter V4 (API and Web Service)'s 4 sections, in file order. Grounds the chapter and section names as printed and one requirement per section; the complete 16 rows of this chapter (L1/L2/L3 = 2/8/6) are rendered in the study's Appendix A from the same file.

<span id="s6"></span>
> V5,File Handling,V5.1,File Handling Documentation,V5.1.1,"Verify that the documentation defines the permitted file types, expected file extensions, and maximum size (including unpacked size) for each upload feature. Additionally, ensure that the documentation specifies how files are made safe for end-users to download and process, such as how the application behaves when a malicious file is detected.",2
> V5,File Handling,V5.2,File Upload and Content,V5.2.1,Verify that the application will only accept files of a size which it can process without causing a loss of performance or a denial of service attack.,1
> V5,File Handling,V5.3,File Storage,V5.3.1,"Verify that files uploaded or generated by untrusted input and stored in a public folder, are not executed as server-side program code when accessed directly with an HTTP request.",1
> V5,File Handling,V5.4,File Download,V5.4.1,"Verify that the application validates or ignores user-submitted filenames, including in a JSON, JSONP, or URL parameter and specifies a filename in the Content-Disposition header field in the response.",2

Scope: Verbatim CSV rows: the first requirement of each of chapter V5 (File Handling)'s 4 sections, in file order. Grounds the chapter and section names as printed and one requirement per section; the complete 13 rows of this chapter (L1/L2/L3 = 4/5/4) are rendered in the study's Appendix A from the same file.

<span id="s7"></span>
> V6,Authentication,V6.1,Authentication Documentation,V6.1.1,"Verify that application documentation defines how controls such as rate limiting, anti-automation, and adaptive response, are used to defend against attacks such as credential stuffing and password brute force. The documentation must make clear how these controls are configured and prevent malicious account lockout.",1
> V6,Authentication,V6.2,Password Security,V6.2.1,Verify that user set passwords are at least 8 characters in length although a minimum of 15 characters is strongly recommended.,1
> V6,Authentication,V6.3,General Authentication Security,V6.3.1,Verify that controls to prevent attacks such as credential stuffing and password brute force are implemented according to the application's security documentation.,1
> V6,Authentication,V6.4,Authentication Factor Lifecycle and Recovery,V6.4.1,"Verify that system generated initial passwords or activation codes are securely randomly generated, follow the existing password policy, and expire after a short period of time or after they are initially used. These initial secrets must not be permitted to become the long term password.",1
> V6,Authentication,V6.5,General Multi-factor authentication requirements,V6.5.1,"Verify that lookup secrets, out-of-band authentication requests or codes, and time-based one-time passwords (TOTPs) are only successfully usable once.",2
> V6,Authentication,V6.6,Out-of-Band authentication mechanisms,V6.6.1,"Verify that authentication mechanisms using the Public Switched Telephone Network (PSTN) to deliver One-time Passwords (OTPs) via phone or SMS are offered only when the phone number has previously been validated, alternate stronger methods (such as Time based One-time Passwords) are also offered, and the service provides information on their security risks to users. For L3 applications, phone and SMS must not be available as options.",2
> V6,Authentication,V6.7,Cryptographic authentication mechanism,V6.7.1,Verify that the certificates used to verify cryptographic authentication assertions are stored in a way protects them from modification.,3
> V6,Authentication,V6.8,Authentication with an Identity Provider,V6.8.1,"Verify that, if the application supports multiple identity providers (IdPs), the user's identity cannot be spoofed via another supported identity provider (eg. by using the same user identifier). The standard mitigation would be for the application to register and identify the user using a combination of the IdP ID (serving as a namespace) and the user's ID in the IdP.",2

Scope: Verbatim CSV rows: the first requirement of each of chapter V6 (Authentication)'s 8 sections, in file order. Grounds the chapter and section names as printed and one requirement per section; the complete 47 rows of this chapter (L1/L2/L3 = 13/22/12) are rendered in the study's Appendix A from the same file.

<span id="s8"></span>
> V7,Session Management,V7.1,Session Management Documentation,V7.1.1,"Verify that the user's session inactivity timeout and absolute maximum session lifetime are documented, are appropriate in combination with other controls, and that the documentation includes justification for any deviations from NIST SP 800-63B re-authentication requirements.",2
> V7,Session Management,V7.2,Fundamental Session Management Security,V7.2.1,"Verify that the application performs all session token verification using a trusted, backend service.",1
> V7,Session Management,V7.3,Session Timeout,V7.3.1,Verify that there is an inactivity timeout such that re-authentication is enforced according to risk analysis and documented security decisions.,2
> V7,Session Management,V7.4,Session Termination,V7.4.1,"Verify that when session termination is triggered (such as logout or expiration), the application disallows any further use of the session. For reference tokens or stateful sessions, this means invalidating the session data at the application backend. Applications using self-contained tokens will need a solution such as maintaining a list of terminated tokens, disallowing tokens produced before a per-user date and time or rotating a per-user signing key.",1
> V7,Session Management,V7.5,Defenses Against Session Abuse,V7.5.1,"Verify that the application requires full re-authentication before allowing modifications to sensitive account attributes which may affect authentication such as email address, phone number, MFA configuration, or other information used in account recovery.",2
> V7,Session Management,V7.6,Federated Re-authentication,V7.6.1,"Verify that session lifetime and termination between Relying Parties (RPs) and Identity Providers (IdPs) behave as documented, requiring re-authentication as necessary such as when the maximum time between IdP authentication events is reached.",2

Scope: Verbatim CSV rows: the first requirement of each of chapter V7 (Session Management)'s 6 sections, in file order. Grounds the chapter and section names as printed and one requirement per section; the complete 19 rows of this chapter (L1/L2/L3 = 6/12/1) are rendered in the study's Appendix A from the same file.

<span id="s9"></span>
> V8,Authorization,V8.1,Authorization Documentation,V8.1.1,Verify that authorization documentation defines rules for restricting function-level and data-specific access based on consumer permissions and resource attributes.,1
> V8,Authorization,V8.2,General Authorization Design,V8.2.1,Verify that the application ensures that function-level access is restricted to consumers with explicit permissions.,1
> V8,Authorization,V8.3,Operation Level Authorization,V8.3.1,"Verify that the application enforces authorization rules at a trusted service layer and doesn't rely on controls that an untrusted consumer could manipulate, such as client-side JavaScript.",1
> V8,Authorization,V8.4,Other Authorization Considerations,V8.4.1,Verify that multi-tenant applications use cross-tenant controls to ensure consumer operations will never affect tenants with which they do not have permissions to interact.,2

Scope: Verbatim CSV rows: the first requirement of each of chapter V8 (Authorization)'s 4 sections, in file order. Grounds the chapter and section names as printed and one requirement per section; the complete 13 rows of this chapter (L1/L2/L3 = 4/3/6) are rendered in the study's Appendix A from the same file.

<span id="s10"></span>
> V9,Self-contained Tokens,V9.1,Token source and integrity,V9.1.1,Verify that self-contained tokens are validated using their digital signature or MAC to protect against tampering before accepting the token's contents.,1
> V9,Self-contained Tokens,V9.2,Token content,V9.2.1,"Verify that, if a validity time span is present in the token data, the token and its content are accepted only if the verification time is within this validity time span. For example, for JWTs, the claims 'nbf' and 'exp' must be verified.",1

Scope: Verbatim CSV rows: the first requirement of each of chapter V9 (Self-contained Tokens)'s 2 sections, in file order. Grounds the chapter and section names as printed and one requirement per section; the complete 7 rows of this chapter (L1/L2/L3 = 4/3/0) are rendered in the study's Appendix A from the same file.

<span id="s11"></span>
> V10,OAuth and OIDC,V10.1,Generic OAuth and OIDC Security,V10.1.1,"Verify that tokens are only sent to components that strictly need them. For example, when using a backend-for-frontend pattern for browser-based JavaScript applications, access and refresh tokens shall only be accessible for the backend.",2
> V10,OAuth and OIDC,V10.2,OAuth Client,V10.2.1,"Verify that, if the code flow is used, the OAuth client has protection against browser-based request forgery attacks, commonly known as cross-site request forgery (CSRF), which trigger token requests, either by using proof key for code exchange (PKCE) functionality or checking the 'state' parameter that was sent in the authorization request.",2
> V10,OAuth and OIDC,V10.3,OAuth Resource Server,V10.3.1,"Verify that the resource server only accepts access tokens that are intended for use with that service (audience). The audience may be included in a structured access token (such as the 'aud' claim in JWT), or it can be checked using the token introspection endpoint.",2
> V10,OAuth and OIDC,V10.4,OAuth Authorization Server,V10.4.1,Verify that the authorization server validates redirect URIs based on a client-specific allowlist of pre-registered URIs using exact string comparison.,1
> V10,OAuth and OIDC,V10.5,OIDC Client,V10.5.1,"Verify that the client (as the relying party) mitigates ID Token replay attacks. For example, by ensuring that the 'nonce' claim in the ID Token matches the 'nonce' value sent in the authentication request to the OpenID Provider (in OAuth2 refereed to as the authorization request sent to the authorization server).",2
> V10,OAuth and OIDC,V10.6,OpenID Provider,V10.6.1,"Verify that the OpenID Provider only allows values 'code', 'ciba', 'id_token', or 'id_token code' for response mode. Note that 'code' is preferred over 'id_token code' (the OIDC Hybrid flow), and 'token' (any Implicit flow) must not be used.",2
> V10,OAuth and OIDC,V10.7,Consent Management,V10.7.1,"Verify that the authorization server ensures that the user consents to each authorization request. If the identity of the client cannot be assured, the authorization server must always explicitly prompt the user for consent.",2

Scope: Verbatim CSV rows: the first requirement of each of chapter V10 (OAuth and OIDC)'s 7 sections, in file order. Grounds the chapter and section names as printed and one requirement per section; the complete 36 rows of this chapter (L1/L2/L3 = 5/24/7) are rendered in the study's Appendix A from the same file.

<span id="s12"></span>
> V11,Cryptography,V11.1,Cryptographic Inventory and Documentation,V11.1.1,"Verify that there is a documented policy for management of cryptographic keys and a cryptographic key lifecycle that follows a key management standard such as NIST SP 800-57. This should include ensuring that keys are not overshared (for example, with more than two entities for shared secrets and more than one entity for private keys).",2
> V11,Cryptography,V11.2,Secure Cryptography Implementation,V11.2.1,Verify that industry-validated implementations (including libraries and hardware-accelerated implementations) are used for cryptographic operations.,2
> V11,Cryptography,V11.3,Encryption Algorithms,V11.3.1,"Verify that insecure block modes (e.g., ECB) and weak padding schemes (e.g., PKCS#1 v1.5) are not used.",1
> V11,Cryptography,V11.4,Hashing and Hash-based Functions,V11.4.1,"Verify that only approved hash functions are used for general cryptographic use cases, including digital signatures, HMAC, KDF, and random bit generation. Disallowed hash functions, such as MD5, must not be used for any cryptographic purpose.",1
> V11,Cryptography,V11.5,Random Values,V11.5.1,Verify that all random numbers and strings which are intended to be non-guessable must be generated using a cryptographically secure pseudo-random number generator (CSPRNG) and have at least 128 bits of entropy. Note that UUIDs do not respect this condition.,2
> V11,Cryptography,V11.6,Public Key Cryptography,V11.6.1,"Verify that only approved cryptographic algorithms and modes of operation are used for key generation and seeding, and digital signature generation and verification. Key generation algorithms must not generate insecure keys vulnerable to known attacks, for example, RSA keys which are vulnerable to Fermat factorization.",2
> V11,Cryptography,V11.7,In-Use Data Cryptography,V11.7.1,"Verify that full memory encryption is in use that protects sensitive data while it is in use, preventing access by unauthorized users or processes.",3

Scope: Verbatim CSV rows: the first requirement of each of chapter V11 (Cryptography)'s 7 sections, in file order. Grounds the chapter and section names as printed and one requirement per section; the complete 24 rows of this chapter (L1/L2/L3 = 3/11/10) are rendered in the study's Appendix A from the same file.

<span id="s13"></span>
> V12,Secure Communication,V12.1,General TLS Security Guidance,V12.1.1,"Verify that only the latest recommended versions of the TLS protocol are enabled, such as TLS 1.2 and TLS 1.3. The latest version of the TLS protocol must be the preferred option.",1
> V12,Secure Communication,V12.2,HTTPS Communication with External Facing Services,V12.2.1,"Verify that TLS is used for all connectivity between a client and external facing, HTTP-based services, and does not fall back to insecure or unencrypted communications.",1
> V12,Secure Communication,V12.3,General Service to Service Communication Security,V12.3.1,"Verify that an encrypted protocol such as TLS is used for all inbound and outbound connections to and from the application, including monitoring systems, management tools, remote access and SSH, middleware, databases, mainframes, partner systems, or external APIs. The server must not fall back to insecure or unencrypted protocols.",2

Scope: Verbatim CSV rows: the first requirement of each of chapter V12 (Secure Communication)'s 3 sections, in file order. Grounds the chapter and section names as printed and one requirement per section; the complete 12 rows of this chapter (L1/L2/L3 = 3/6/3) are rendered in the study's Appendix A from the same file.

<span id="s14"></span>
> V13,Configuration,V13.1,Configuration Documentation,V13.1.1,Verify that all communication needs for the application are documented. This must include external services which the application relies upon and cases where an end user might be able to provide an external location to which the application will then connect.,2
> V13,Configuration,V13.2,Backend Communication Configuration,V13.2.1,"Verify that communications between backend application components that don't support the application's standard user session mechanism, including APIs, middleware, and data layers, are authenticated. Authentication must use individual service accounts, short-term tokens, or certificate-based authentication and not unchanging credentials such as passwords, API keys, or shared accounts with privileged access.",2
> V13,Configuration,V13.3,Secret Management,V13.3.1,"Verify that a secrets management solution, such as a key vault, is used to securely create, store, control access to, and destroy backend secrets. These could include passwords, key material, integrations with databases and third-party systems, keys and seeds for time-based tokens, other internal secrets, and API keys. Secrets must not be included in application source code or included in build artifacts. For an L3 application, this must involve a hardware-backed solution such as an HSM.",2
> V13,Configuration,V13.4,Unintended Information Leakage,V13.4.1,"Verify that the application is deployed either without any source control metadata, including the .git or .svn folders, or in a way that these folders are inaccessible both externally and to the application itself.",1

Scope: Verbatim CSV rows: the first requirement of each of chapter V13 (Configuration)'s 4 sections, in file order. Grounds the chapter and section names as printed and one requirement per section; the complete 21 rows of this chapter (L1/L2/L3 = 1/12/8) are rendered in the study's Appendix A from the same file.

<span id="s15"></span>
> V14,Data Protection,V14.1,Data Protection Documentation,V14.1.1,"Verify that all sensitive data created and processed by the application has been identified and classified into protection levels. This includes data that is only encoded and therefore easily decoded, such as Base64 strings or the plaintext payload inside a JWT. Protection levels need to take into account any data protection and privacy regulations and standards which the application is required to comply with.",2
> V14,Data Protection,V14.2,General Data Protection,V14.2.1,"Verify that sensitive data is only sent to the server in the HTTP message body or header fields, and that the URL and query string do not contain sensitive information, such as an API key or session token.",1
> V14,Data Protection,V14.3,Client-side Data Protection,V14.3.1,"Verify that authenticated data is cleared from client storage, such as the browser DOM, after the client or session is terminated. The 'Clear-Site-Data' HTTP response header field may be able to help with this but the client-side should also be able to clear up if the server connection is not available when the session is terminated.",1

Scope: Verbatim CSV rows: the first requirement of each of chapter V14 (Data Protection)'s 3 sections, in file order. Grounds the chapter and section names as printed and one requirement per section; the complete 13 rows of this chapter (L1/L2/L3 = 2/7/4) are rendered in the study's Appendix A from the same file.

<span id="s16"></span>
> V15,Secure Coding and Architecture,V15.1,Secure Coding and Architecture Documentation,V15.1.1,"Verify that application documentation defines risk based remediation time frames for 3rd party component versions with vulnerabilities and for updating libraries in general, to minimize the risk from these components.",1
> V15,Secure Coding and Architecture,V15.2,Security Architecture and Dependencies,V15.2.1,Verify that the application only contains components which have not breached the documented update and remediation time frames.,1
> V15,Secure Coding and Architecture,V15.3,Defensive Coding,V15.3.1,"Verify that the application only returns the required subset of fields from a data object. For example, it should not return an entire data object, as some individual fields should not be accessible to users.",1
> V15,Secure Coding and Architecture,V15.4,Safe Concurrency,V15.4.1,"Verify that shared objects in multi-threaded code (such as caches, files, or in-memory objects accessed by multiple threads) are accessed safely by using thread-safe types and synchronization mechanisms like locks or semaphores to avoid race conditions and data corruption.",3

Scope: Verbatim CSV rows: the first requirement of each of chapter V15 (Secure Coding and Architecture)'s 4 sections, in file order. Grounds the chapter and section names as printed and one requirement per section; the complete 21 rows of this chapter (L1/L2/L3 = 3/10/8) are rendered in the study's Appendix A from the same file.

<span id="s17"></span>
> V16,Security Logging and Error Handling,V16.1,Security Logging Documentation,V16.1.1,"Verify that an inventory exists documenting the logging performed at each layer of the application's technology stack, what events are being logged, log formats, where that logging is stored, how it is used, how access to it is controlled, and for how long logs are kept.",2
> V16,Security Logging and Error Handling,V16.2,General Logging,V16.2.1,"Verify that each log entry includes necessary metadata (such as when, where, who, what) that would allow for a detailed investigation of the timeline when an event happens.",2
> V16,Security Logging and Error Handling,V16.3,Security Events,V16.3.1,"Verify that all authentication operations are logged, including successful and unsuccessful attempts. Additional metadata, such as the type of authentication or factors used, should also be collected.",2
> V16,Security Logging and Error Handling,V16.4,Log Protection,V16.4.1,Verify that all logging components appropriately encode data to prevent log injection.,2
> V16,Security Logging and Error Handling,V16.5,Error Handling,V16.5.1,"Verify that a generic message is returned to the consumer when an unexpected or security-sensitive error occurs, ensuring no exposure of sensitive internal system data such as stack traces, queries, secret keys, and tokens.",2

Scope: Verbatim CSV rows: the first requirement of each of chapter V16 (Security Logging and Error Handling)'s 5 sections, in file order. Grounds the chapter and section names as printed and one requirement per section; the complete 17 rows of this chapter (L1/L2/L3 = 0/16/1) are rendered in the study's Appendix A from the same file.

<span id="s18"></span>
> V17,WebRTC,V17.1,TURN Server,V17.1.1,"Verify that the Traversal Using Relays around NAT (TURN) service only allows access to IP addresses that are not reserved for special purposes (e.g., internal networks, broadcast, loopback). Note that this applies to both IPv4 and IPv6 addresses.",2
> V17,WebRTC,V17.2,Media,V17.2.1,Verify that the key for the Datagram Transport Layer Security (DTLS) certificate is managed and protected based on the documented policy for management of cryptographic keys.,2
> V17,WebRTC,V17.3,Signaling,V17.3.1,Verify that the signaling server is able to continue processing legitimate incoming signaling messages during a flood attack. This should be achieved by implementing rate limiting at the signaling level.,2

Scope: Verbatim CSV rows: the first requirement of each of chapter V17 (WebRTC)'s 3 sections, in file order. Grounds the chapter and section names as printed and one requirement per section; the complete 12 rows of this chapter (L1/L2/L3 = 0/7/5) are rendered in the study's Appendix A from the same file.

<span id="s19"></span>
> Census of the fetched CSV (computed 2026-12-27 from asvs-5.0.0.csv): 345 data rows, 345 distinct req_id values, 17 chapters, 80 distinct (chapter, section) pairs. Requirements per Level: L1 = 70, L2 = 183, L3 = 92 (L1 = 20.3% of 345; L1+L2 = 253 = 73.3%). Per chapter L1/L2/L3: V1 8/19/3; V2 4/7/2; V3 8/11/12; V4 2/8/6; V5 4/5/4; V6 13/22/12; V7 6/12/1; V8 4/3/6; V9 4/3/0; V10 5/24/7; V11 3/11/10; V12 3/6/3; V13 1/12/8; V14 2/7/4; V15 3/10/8; V16 0/16/1; V17 0/7/5.

Scope: This span is the author's measurement of the fetched CSV, not OWASP prose, and is quoted as such. Establishes the row, chapter, section and level counts the study's Appendix A reproduces; it says nothing about how any requirement should be applied.
