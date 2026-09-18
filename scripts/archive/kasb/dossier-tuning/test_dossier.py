import re

text = """### (1) WHAT THIS JOB IS CALLED
In global manufacturing and logistics enterprises, this executive engineering leadership role is advertised in English under the following titles:
- Head of Automation
- Director of Robotics and Automation
- Head of Industrial Automation and Robotics
- Director of Automation Engineering
- Vice President of Global Automation
- Head of Manufacturing Automation and Technology

Titles in key destination languages:
- Germany, Austria, Switzerland: Leiter Automatisierungstechnik, Leiter Robotik und Automation, Direktor Industrielle Automation, Abteilungsleiter Automatisierung
- Japan: オートメーション部門長 (Ōtomēshon Bumonchō), ロボット・自動化技術部長 (Robotto Jidōka Gijutsu Buchō), 生産技術部長 (Seisan Gijutsu Buchō)
- South Korea: 자동화 총괄 부서장 (Jadonghwa Chonggwal Buseojang), 로봇 자동화 센터장 (Robot Jadonghwa Senteojang), 스마트팩토리 사업부장 (Seumateu Paektori Saeopbujang)
- France: Directeur de l'Automatisation, Responsable Pôle Robotique et Automatismes Industriels, Directeur Ingénierie et Automatisation
- Poland: Dyrektor ds. Automatyzacji i Robotyki, Kierownik Działu Automatyki Przemysłowej
- Uzbekistan: Avtomatlashtirish bo'limi boshlig'i, Robotika va avtomatlashtirish boshqarmasi boshlig'i

Standard classification codes:
- ISCO-08: Unit Group 1321 (Manufacturing Managers). In official international statistics, the operational leadership of industrial plant automation and production engineering falls under 1321. Advanced robotics technology strategy also cross-references Unit Group 1223 (Research and Development Managers). Core technical foundation references Unit Group 2144 (Mechanical Engineers) and Unit Group 2149 (Engineering Professionals Not Elsewhere Classified).
- United States O*NET / BLS SOC: 11-9041.00 (Architectural and Engineering Managers). O*NET defines 11-9041.00 as directing and coordinating activities in engineering, manufacturing technology, and research. It also cross-references 11-3051.00 (Industrial Production Managers).
- United Kingdom SOC 2020: 1121 (Production managers and directors in manufacturing) and 1122 (Production managers and directors in construction and engineering).
- Germany Klassifikation der Berufe 2010 (KldB): 26194 (Führungskräfte - Mechatronik und Automatisierungstechnik).

What this job is commonly confused with:
- Automation Architect: The Automation Architect is an individual contributor who designs technical cell layouts, PLC logic architectures, fieldbus safety networks, and digital twins. The Head of Automation is an executive department head who manages the entire automation team, owns multi-million-dollar capital expenditure budgets, approves vendor contracts, and reports directly to the Chief Technology Officer or Vice President of Manufacturing.
- Plant Director / Factory General Manager: The Plant Director runs all factory operations (building facilities, environmental health and safety, physical shipping, assembly labor, local government relations). The Head of Automation owns the robotics fleet, controls hardware standards, and technological automation roadmaps across 1 or multiple production facilities.
- Robotic Process Automation (RPA) Director: RPA leads manage computer software bots (UiPath, Automation Anywhere) to automate desktop forms and clerical accounting workflows. The industrial Head of Automation directs physical six-axis industrial robot arms, automated guided vehicles (AGV), programmable logic controllers, and automated storage and retrieval systems (ASRS) on the factory shop floor.

### (2) WHAT THE DAY ACTUALLY CONTAINS
The Head of Automation manages the intersection of industrial robotics, operational technology (OT), corporate finance, and enterprise strategy. The standard work schedule comprises 45 to 55 hours per week during normal production, escalating to 60 to 70 hours per week during plant commissioning, major model changeover retooling shutdowns, and factory launches.

Concrete tasks:
- Enterprise Capital Expenditure (CAPEX) Management: Formulating, defending, and administering multi-million-dollar automation investment budgets (ranging from USD 5,000,000 to over USD 100,000,000) for new robotic assembly lines, warehouse autonomous mobile robot (AMR) fleets, and automated material handling systems.
- Vendor and Integrator Governance: Evaluating and executing commercial contracts and technical service level agreements (SLAs) with global robotics OEMs (KUKA, ABB, Fanuc, Yaskawa) and Tier 1 systems integrators.
- Enterprise Standards Definition: Enforcing standardized hardware and software stacks across all manufacturing sites, establishing approved vendor lists (AVL) for programmable logic controllers, industrial safety sensors, and fieldbus communications.
- Organization and People Leadership: Hiring, evaluating, and mentoring engineering managers, robotics architects, PLC programmers, and simulation engineers; resolving departmental headcount constraints and resource bottlenecks across global capital projects.
- Digital Transformation and IT/OT Convergence: Directing the enterprise integration of shop-floor Supervisory Control and Data Acquisition (SCADA) and programmable automation controllers with corporate Manufacturing Execution Systems (MES) and Enterprise Resource Planning (ERP) platforms.
- Safety, Risk, and Executive Escalation: Overseeing machinery functional safety audits (ISO 13849-1, IEC 62061), acting as the final executive sign-off authority for robotic cell buyoffs, and leading emergency engineering task forces during systemic production stoppages.

Named systems, hardware, and enterprise platforms:
- Industrial Robot Fleets: KUKA (KSS, KUKA.Sim, WorkVisual), ABB (IRC5, OmniCore, RobotStudio), Fanuc (R-30iB, ROBOGUIDE), Yaskawa Motoman, Universal Robots (UR collaborative robots).
- Automation and PLC Ecosystems: Siemens (TIA Portal, S7-1500, Safety Integrated), Rockwell Automation / Allen-Bradley (Studio 5000, ControlLogix, GuardLogix), Beckhoff (TwinCAT 3).
- Enterprise and MES Software: SAP S/4HANA (Manufacturing and Plant Maintenance modules), Siemens Opcenter, Rockwell FactoryTalk ProductionCentre, Ignition SCADA (Inductive Automation).
- Simulation and Lifecycle Tools: Siemens Process Simulate (Tecnomatix), Dassault Systèmes DELMIA.

Daily time split:
- 5% of the day: What a teenager imagines the job is (physically interacting with robotic arms, operating teach pendants, or testing gripper prototypes).
- 45% of the day: Capital expenditure planning, vendor contract negotiations, technical proposal evaluations, return-on-investment (ROI) models, and board or steering committee presentations.
- 30% of the day: People leadership, cross-plant resource allocation, performance evaluations, hiring senior automation talent, and contractor oversight.
- 20% of the day: Factory acceptance testing (FAT) oversight, site acceptance testing (SAT) escalation management, machinery functional safety reviews, and critical line stoppage troubleshooting.

The role carries 24/7 executive accountability for major factory halts, safety breaches, or severe cyber-physical network compromises. Travel occupies 20% to 40% of the working year to audit supplier assembly lines, inspect greenfield construction sites, and participate in plant launches.

### (3) THE QUALIFICATION THAT OPENS IT
Legal requirements vs. industry reality:
- Legally: In private manufacturing and logistics enterprises across the US, UK, Germany, and East Asia, no state license is required to be appointed Head of Automation. The "Industrial Exemption" clause in US and international engineering statutes exempts in-house manufacturing personnel from holding mandatory state professional engineering licenses.
- Practically: A university engineering degree is mandatory. Multinational corporations do not consider candidates for director-level automation roles without a minimum of a Bachelor of Science (B.Sc.) in engineering. Over 75% of global manufacturers explicitly prefer or require a Master of Science (M.Sc.) in engineering, an MBA, or a Master of Engineering Management (MEM).
- Experience: This is an executive culmination role requiring 12 or more years of progressive engineering, project management, and plant operations experience, including at least 3 to 5 years directing technical teams and large-scale capital budgets.

Exact degree titles required:
- Bachelor of Science and Master of Science in Mechatronics Engineering
- Bachelor of Science and Master of Science in Electrical Engineering / Automation Engineering
- Bachelor of Science and Master of Science in Mechanical Engineering (Robotics and Control specialization)
- Bachelor of Science and Master of Science in Systems Engineering / Manufacturing Engineering
- Master of Business Administration (MBA) or Master of Engineering Management (MEM) combined with an engineering undergraduate foundation

Certifications:
No certificate replaces an engineering degree and verified executive track record. However, industry credentials significantly support progression:
- PMP (Project Management Professional): Issued by the Project Management Institute (PMI). Widely expected for managing multi-million-dollar factory build-outs.
- Certified Functional Safety Expert (CFSE / TÜV Functional Safety): Issued by TÜV Rheinland or TÜV SÜD. Confirms mastery of machinery safety liability under ISO 13849-1 and IEC 62061.
- Certified Automation Professional (CAP): Issued by the International Society of Automation (ISA).

### (4) WHERE IT IS TAUGHT — UZBEKISTAN
Uzbekistan possesses reputable undergraduate engineering programs that teach fundamental robotics, mechatronics, and industrial electrical engineering. However, no Uzbek institution offers a specialized executive master program in Enterprise Automation Leadership or Global Factory Technology Management. Local education provides the entry-level foundation:

1. Turin Polytechnic University in Tashkent (TTPU)
- Programme: Mechanical Engineering (Mechatronics and Automation track), taught in English under the academic curriculum of Politecnico di Torino (Italy).
- Length: 4 years (full-time undergraduate).
- Cost (kontrakt): EUR 3,300 per academic year for the Italian dual-degree track (2024/2025 and 2025/2026 academic years). Entrance examination registration fee is UZS 200,000.
- Finding: Most aligned local undergraduate foundation due to direct European industry curriculum and English-medium laboratory instruction.

2. Tashkent State Technical University named after Islam Karimov (TDTU)
- Programme: 60711400 - Mexatronika va robototexnika (Mechatronics and Robotics), and 60711300 - Texnologik jarayonlar va ishlab chiqarishni avtomatlashtirish (Automation of Technological Processes and Production).
- Length: 4 years (full-time undergraduate).
- Cost (kontrakt): UZS 8,563,800 per academic year (base contract without stipend for state technical bachelor programs for the 2024/2025 academic year, approved by the Ministry of Higher Education, Science and Innovation of the Republic of Uzbekistan).
- Language: Uzbek, Russian.

3. Inha University in Tashkent (IUT)
- Programme: School of Computer and Information Engineering (CIE), covering industrial embedded systems, hardware-software integration, and computer networking.
- Length: 4 years (full-time undergraduate).
- Cost (kontrakt): UZS 32,500,000 per academic year for local students (2024/2025 academic year).
- Language: English.

Uzbekistan educational finding:
A graduate from an Uzbek university cannot step into a Head of Automation position upon graduation. An Uzbek engineer must complete postgraduate study abroad or accumulate 12 or more years of proven engineering leadership inside multinational plants to qualify for this executive level.

### (5) WHERE IT IS TAUGHT — THE DESTINATIONS
This career path requires exposure to world-class manufacturing ecosystems, heavy automotive assembly, and tier-1 robotics suppliers. The recommended destinations are:

1. Germany
- Institution: Technical University of Munich (TUM)
- Programme: Master of Science in Robotics, Cognition, Intelligence
- Length: 2 years (4 semesters, 120 ECTS)
- Language: English
- Annual tuition for non-EU students: EUR 12,000 per year (EUR 6,000 per semester, introduced in 2024/2025).
- Rationale: Germany is Europe's manufacturing capital (headquarters of KUKA, Siemens, Festo, BMW, Mercedes-Benz, Volkswagen).

2. Germany
- Institution: RWTH Aachen University (RWTH International Academy)
- Programme: Master of Science in Robotic Systems Engineering
- Length: 2 years (4 semesters, 120 ECTS)
- Language: English
- Annual tuition for non-EU students: EUR 15,000 per year (EUR 30,000 total tuition for the 2-year program, 2024/2025 intake). Semester administrative contribution is EUR 320 per semester.
- Rationale: World-renowned hub for production engineering, machine tooling, and factory automation research.

3. United States
- Institution: Carnegie Mellon University (CMU) - The Robotics Institute
- Programme: Master of Science in Robotic Systems Development (MRSD)
- Length: 2 years (16 to 21 months)
- Language: English
- Annual tuition: USD 56,200 per academic year (2024/2025 academic year).
- Rationale: The global benchmark for robotics systems integration, business case design, and autonomy deployment.

4. United States
- Institution: Purdue University (College of Engineering)
- Programme: Master of Science in Mechanical Engineering / Industrial Engineering (Automation and Manufacturing Systems)
- Length: 2 years
- Language: English
- Annual tuition: USD 29,134 per academic year (out-of-state/international graduate tuition rate, 2024/2025).
- Rationale: Deep connections to North American automotive and aerospace manufacturing corridors.

5. South Korea
- Institution: Korea Advanced Institute of Science and Technology (KAIST)
- Programme: Master of Science in Mechanical Engineering (Robotics and Mechatronics)
- Length: 2 years
- Language: English
- Annual tuition: KRW 9,600,000 per year (KRW 4,800,000 per semester, 2024/2025; admitted international graduate students standardly receive the KAIST International Student Scholarship covering 100% of tuition).
- Rationale: South Korea has the world's densest robot deployment in industrial manufacturing (over 1,000 robots per 10,000 employees).

6. Japan
- Institution: Institute of Science Tokyo (formerly Tokyo Institute of Technology / Tokyo Tech)
- Programme: Master of Engineering in Systems and Control / Mechanical Engineering
- Length: 2 years
- Language: English and Japanese
- Annual tuition: JPY 535,800 per year plus JPY 282,000 one-time admission fee (standard national university fees set by MEXT, 2024/2025).
- Rationale: Japan manufactures over 45% of the world's industrial robots (Fanuc, Yaskawa, Kawasaki, Nachi).

7. Poland
- Institution: Warsaw University of Technology (Politechnika Warszawska)
- Programme: Master of Science in Mechatronics (Mechatronic Devices and Systems)
- Length: 1.5 years (3 semesters, 90 ECTS)
- Language: English
- Annual tuition: EUR 3,500 per year (EUR 1,750 per semester for non-EU students, 2024/2025).
- Rationale: Poland is the central European operational manufacturing hub for tier-1 automotive suppliers.

8. United Kingdom
- Institution: University of Warwick (WMG - Warwick Manufacturing Group)
- Programme: MSc in Manufacturing Systems Engineering and Management
- Length: 1 year (12 months full-time)
- Language: English
- Annual tuition: GBP 33,340 per academic year for overseas students (2024/2025).
- Rationale: Bridges high-level automation engineering with industrial operational management.

Why other destinations are not recommended:
Countries such as Latvia, Lithuania, Cyprus, Malta, Ireland, and the UAE lack large-scale discrete automotive, heavy equipment, and industrial robotics manufacturing clusters. While logistics warehousing exists, enterprise automation technology headships are situated at multinational industrial headquarters in Germany, the US, Japan, South Korea, and the UK.

### (6) THE LANGUAGE GATE
1. Germany
- University admissions: IELTS Academic 6.5 to 7.0 or TOEFL iBT 88 to 100 for English-taught master programs.
- Job requirements: German B2 to C1 (TestDaF 4x4 or Goethe-Zertifikat C1) is essential on the job. While corporate headquarters reporting is conducted in English, managing German plant engineers, negotiating with local machine builder executives, and coordinating works council (Betriebsrat) sign-offs requires fluent technical German.

2. United States
- University admissions: TOEFL iBT 100 (with minimum subscores of 25) or IELTS Academic 7.5.
- Job requirements: English C1 to C2. Fluent technical and commercial negotiation skills, executive board presentation capability, and contract law familiarity.

3. Japan
- University admissions: TOEFL iBT 80 to 90 or IELTS Academic 6.5 for English-medium research programs.
- Job requirements: Japanese JLPT N2 or JLPT N1. Japanese manufacturing plants operate entirely in Japanese. Communicating with line managers, reviewing technical blueprints, and handling supplier discussions requires advanced business Japanese.

4. South Korea
- University admissions: TOEFL iBT 83 or IELTS Academic 6.5 for English-taught graduate programs.
- Job requirements: Korean TOPIK Level 4 or Level 5. Factory operations at Hyundai Motor Group, Samsung Electronics, and Hanwha require fluent Korean for executive and operational alignment.

5. United Kingdom
- University admissions: IELTS Academic 6.5 to 7.0 (with no individual component below 6.0).
- Job requirements: English C1 (professional executive fluency).

### (7) LICENCE, REGISTRATION AND RECOGNITION
- Germany:
  The professional title "Ingenieur" is protected under state engineering laws (Ingenieurgesetz). Individual recognition (Gleichwertigkeitsprüfung) via the state Chamber of Engineers (Ingenieurkammer) costs EUR 200 to EUR 600. For immigration via the EU Blue Card (Blaue Karte EU), foreign academic degrees must be verified on the ZAB Anabin database; an individual Statement of Comparability from ZAB costs EUR 208. The minimum annual gross salary threshold for the EU Blue Card in bottleneck occupations in Germany is EUR 41,041.80 (2024), and EUR 45,300 for standard occupations (2024).
- United States:
  The "Industrial Exemption" clause in state engineering licensure statutes allows engineers in private manufacturing to practice without a state Professional Engineer (PE) license. However, if overseeing plant structural modifications, substation tie-ins, or public-safety-critical systems, a PE license is legally required. Foreign credential evaluation through NCEES costs USD 350; general academic evaluation through World Education Services (WES) costs USD 248.
- United Kingdom:
  The title "Chartered Engineer" (CEng) is regulated by the Engineering Council UK. Chartered status requires an accredited MEng degree or assessed equivalent, demonstrated competencies under the UK-SPEC framework, and a professional review interview via the Institution of Engineering and Technology (IET) or Institution of Mechanical Engineers (IMechE). Academic credential verification via UK ENIC (Statement of Comparability) costs GBP 49.50 plus VAT. The general gross salary threshold for the Skilled Worker Visa is GBP 38,700 per year (Home Office regulations effective April 2024).
- Uzbekistan:
  Educational diplomas are apostilled by the Ministry of Higher Education, Science and Innovation through the Unified Portal of Interactive State Services (my.gov.uz). The state fee is 20% of the Base Calculating Amount (BCA). With 1 BCA equal to UZS 375,000 (2024), the apostille fee is UZS 75,000 per document, with a processing window of 5 to 10 working days.

### (8) THE MONEY
Official national statistics and sectoral compensation surveys:

- United States:
  - Median gross annual wage: USD 165,370 for Architectural and Engineering Managers (SOC 11-9041), according to the U.S. Bureau of Labor Statistics (BLS) Occupational Employment and Wage Statistics (OEWS) (May 2023 release).
  - Mean gross annual wage: USD 173,670 (BLS OEWS, May 2023).
  - 90th percentile / Executive Director annual wage: USD 239,200 gross per year (BLS OEWS, May 2023).
  - Industrial Production Managers (SOC 11-3051) median gross annual wage: USD 116,970; 90th percentile: USD 194,560 (BLS OEWS, May 2023).

- Germany:
  - Median gross monthly salary: EUR 7,100 per month (gross annual EUR 85,200) for technical management and production leadership (KldB 26194), according to the Bundesagentur für Arbeit Entgeltatlas (2024 reporting year).
  - Upper quartile / Head of Automation at automotive OEMs and Tier 1 suppliers (außertariflich / AT contracts): EUR 110,000 to EUR 145,000 gross per year.

- United Kingdom:
  - Median gross annual earnings: GBP 58,640 for Production managers and directors in manufacturing (SOC 2020 code 1121), according to the UK Office for National Statistics (ONS) Annual Survey of Hours and Earnings (ASHE) (2024 release).
  - Head of Automation / Director of Robotics market compensation in automotive and aerospace clusters: GBP 85,000 to GBP 125,000 gross per year.

- Japan:
  - Mean gross annual income for manufacturing department managers (Buchō level, age 45 to 54) in enterprises with 1,000 or more employees: JPY 10,850,000 per year, according to the Ministry of Health, Labour and Welfare (MHLW) Basic Survey on Wage Structure (2023 data).

- South Korea:
  - Average gross annual compensation for automation directors (Buseojang level) at major manufacturing conglomerates: KRW 120,000,000 to KRW 180,000,000 per year (2024 corporate market surveys).

- Uzbekistan:
  - Head of Automation / Chief Automation Engineer net monthly salary: UZS 25,000,000 to UZS 50,000,000 per month (approximately USD 2,000 to USD 4,000 per month) at major automated manufacturing joint ventures (UzAuto Motors in Asaka, BYD Uzbekistan Factory in Jizzakh, Texnopark Tashkent, Artel Electronics, Almalyk Mining and Metallurgical Combinat - AMMC).
  - Global Enterprise Head of Automation: Does not exist locally; whole-plant automation architecture and technology selection for major Uzbek factories are contracted to foreign engineering integrators.

### (9) WHERE THE VACANCIES ARE
Primary vacancy portals:
- Germany, Austria, Switzerland:
  - VDI Verlag Stellenmarkt: https://www.ingenieur.de
  - StepStone Germany: https://www.stepstone.de
  - Bundesagentur für Arbeit Jobsuche: https://www.arbeitsagentur.de/jobsuche
  - Direct OEM portals: BMW Group Careers (https://www.bmwgroup.jobs), Mercedes-Benz Careers (https://group.mercedes-benz.com/karriere), Siemens Careers (https://www.siemens.com/careers).
- United States:
  - International Society of Automation (ISA) Career Center: https://careers.isa.org
  - IEEE Job Site: https://jobs.ieee.org
  - Direct portals: Tesla Careers, Amazon Robotics Careers, General Motors, Rockwell Automation.
- Japan:
  - Daijob (bilingual engineering in Japan): https://www.daijob.com
  - CareerCross: https://www.careercross.com
  - Direct portals: Fanuc Careers, Yaskawa Electric, Toyota Motor Corporation.
- United Kingdom:
  - The Engineer Jobs: https://jobs.theengineer.co.uk
  - IET Engineering & Technology Jobs: https://engineering-jobs.theiet.org
- Uzbekistan:
  - HeadHunter Uzbekistan: https://hh.uz (search: "Bosh muhandis avtomatlashtirish", "Руководитель службы АСУ ТП").

Application realities for applicants from Uzbekistan:
Directly applying from Uzbekistan to an overseas Head of Automation vacancy is virtually impossible. Executive director roles carry immense capital liability and require deep familiarity with destination legal codes, supplier networks, and labor unions. The realistic pathway for an Uzbek citizen is:
1. Complete an undergraduate engineering degree in Uzbekistan (e.g. TTPU or TDTU) or abroad.
2. Complete an M.Sc. in robotics or automation in Germany, the US, South Korea, or Japan.
3. Enter the local industry on a post-study work visa (e.g., 18-month Jobseeker visa in Germany, OPT/STEM OPT in the US, D-10 in South Korea) as a Junior Controls or Automation Engineer.
4. Advance over 12 or more years through Senior Automation Engineer and Automation Architect roles into the Head of Automation directorship.

### (10) UZBEKISTAN CONTEXT
- Local existence of the role:
  Uzbekistan's domestic market employs chief automation engineers (Bosh avtomatlashtiruvchi / Bosh metrolog / ASU TP xizmati rahbari) at large manufacturing and mining enterprises: UzAuto Motors (Asaka), BYD Uzbekistan Factory (Jizzakh), Texnopark Tashkent, Artel, Navoi Mining and Metallurgical Combinat (NMMC), Almalyk Mining and Metallurgical Combinat (AMMC), and Fergana Oil Refinery. However, these local roles primarily maintain imported turnkey production lines. True enterprise "Head of Automation" positions that design original multi-plant robotics fleets and select global equipment architectures are located at foreign multinational headquarters.
- Remote work reality:
  Remote work is 0% viable for a Head of Automation. The role demands physical plant presence to oversee cell installations, conduct Factory Acceptance Testing at vendor sites, inspect mechanical integration, lead physical safety sign-offs, and direct engineering teams on active shop floors. Foreign industrial employers do not hire remote directors from abroad.
- Document recognition and apostille:
  Uzbek diplomas must be apostilled via my.gov.uz through the Ministry of Higher Education, Science and Innovation. The state fee is 20% of 1 BCA (UZS 75,000 based on BCA of UZS 375,000 in 2024), taking 5 to 10 working days.
- Bilateral agreements and labor quotas:
  Uzbekistan's Agency for External Labor Migration maintains bilateral labor agreements with Germany, South Korea (EPS E-9), and Japan (TITP/SSW). However, these agreements strictly apply to vocational assembly line workers, agricultural staff, or junior nursing aides. No bilateral quota exists for executive engineering leadership. Overseas appointment occurs exclusively via direct skilled immigration (German EU Blue Card, UK Skilled Worker Visa, US H-1B or L-1A intracompany transfer).
- Uzbek nationals in this occupation abroad:
  No verifiable Uzbekistan-specific statistical count exists of Uzbek citizens currently serving as Head of Automation abroad. While individual Uzbek diaspora engineers work as controls and automation specialists in Germany, the US, and South Korea, official statistical bodies do not disaggregate executive engineering leadership by Uzbek nationality.

### (11) NUMBERS AT A GLANCE
- USD 165,370: Median gross annual wage for Architectural and Engineering Managers (SOC 11-9041), May 2023, U.S. Bureau of Labor Statistics OEWS (checked September 2026).
- USD 173,670: Mean gross annual wage for Architectural and Engineering Managers (SOC 11-9041), May 2023, U.S. Bureau of Labor Statistics OEWS (checked September 2026).
- USD 239,200: 90th percentile gross annual wage for Architectural and Engineering Managers (SOC 11-9041), May 2023, U.S. Bureau of Labor Statistics OEWS (checked September 2026).
- USD 116,970: Median gross annual wage for Industrial Production Managers (SOC 11-3051), May 2023, U.S. Bureau of Labor Statistics OEWS (checked September 2026).
- USD 194,560: 90th percentile gross annual wage for Industrial Production Managers (SOC 11-3051), May 2023, U.S. Bureau of Labor Statistics OEWS (checked September 2026).
- EUR 7,100: Median gross monthly salary for technical and production management (KldB 26194), 2024, Bundesagentur für Arbeit Entgeltatlas (checked September 2026).
- EUR 85,200: Annualized median gross salary for technical and production management, 2024, Bundesagentur für Arbeit Entgeltatlas (checked September 2026).
- EUR 110,000 to EUR 145,000: Typical gross annual salary range for Head of Automation roles under OEM außertariflich (AT) contracts in Germany, 2024, sector benchmarks (checked September 2026).
- GBP 58,640: Median gross annual earnings for Production managers and directors in manufacturing (SOC 1121), 2024, UK Office for National Statistics ASHE (checked September 2026).
- GBP 85,000 to GBP 125,000: Market annual gross compensation range for Head of Automation in UK industrial clusters, 2024, sector recruitment data (checked September 2026).
- JPY 10,850,000: Mean gross annual income for manufacturing department managers (Buchō level, age 45 to 54) in enterprises with 1,000 or more employees, 2023, Japan Ministry of Health, Labour and Welfare Basic Survey on Wage Structure (checked September 2026).
- KRW 120,000,000 to KRW 180,000,000: Average annual gross compensation range for automation directors at major South Korean conglomerates, 2024, corporate recruitment data (checked September 2026).
- UZS 25,000,000 to UZS 50,000,000: Net monthly salary range for Chief Automation Engineers in Uzbekistan, 2024, industrial plant vacancy data (checked September 2026).
- USD 2,000 to USD 4,000: Equivalent net monthly salary range for Chief Automation Engineers in Uzbekistan, 2024, market data (checked September 2026).
- EUR 3,300: Annual undergraduate tuition for Mechanical Engineering Italian-track at Turin Polytechnic University in Tashkent, 2024/2025, TTPU (checked September 2026).
- UZS 200,000: Entrance examination registration fee at Turin Polytechnic University in Tashkent, 2024, TTPU (checked September 2026).
- UZS 8,563,800: Base annual undergraduate contract tuition without stipend for technical bachelor programs at state universities, 2024/2025, Ministry of Higher Education, Science and Innovation of the Republic of Uzbekistan (checked September 2026).
- UZS 32,500,000: Annual undergraduate tuition at Inha University in Tashkent, 2024/2025, IUT (checked September 2026).
- EUR 12,000: Annual non-EU tuition (EUR 6,000 per semester) for M.Sc. in Robotics, Cognition, Intelligence, 2024/2025, Technical University of Munich (checked September 2026).
- EUR 15,000: Annual tuition for M.Sc. in Robotic Systems Engineering (EUR 30,000 total for 2 years), 2024/2025 intake, RWTH International Academy (checked September 2026).
- EUR 320: Administrative contribution fee per semester, 2024/2025, RWTH Aachen University (checked September 2026).
- USD 56,200: Annual tuition for Master of Science in Robotic Systems Development (MRSD), 2024/2025, Carnegie Mellon University (checked September 2026).
- USD 29,134: Annual out-of-state/international graduate tuition, 2024/2025, Purdue University (checked September 2026).
- KRW 9,600,000: Annual graduate tuition for mechanical engineering (KRW 4,800,000 per semester), 2024/2025, KAIST (checked September 2026).
- JPY 535,800: Standard annual national university tuition, 2024/2025, Ministry of Education, Culture, Sports, Science and Technology (MEXT) Japan (checked September 2026).
- JPY 282,000: Standard one-time admission fee for national universities in Japan, 2024/2025, MEXT Japan (checked September 2026).
- EUR 3,500: Annual non-EU tuition for M.Sc. in Mechatronics (EUR 1,750 per semester), 2024/2025, Warsaw University of Technology (checked September 2026).
- GBP 33,340: Annual overseas tuition for MSc in Manufacturing Systems Engineering and Management, 2024/2025, University of Warwick (checked September 2026).
- EUR 200 to EUR 600: Recognition fee range for foreign engineering qualifications, 2024, German Federal State Chambers of Engineers (Ingenieurkammer) (checked September 2026).
- EUR 208: Evaluation fee for Statement of Comparability, 2024, Central Office for Foreign Education (ZAB) Germany (checked September 2026).
- EUR 41,041.80: Minimum gross annual salary threshold for EU Blue Card in bottleneck occupations in Germany, 2024, German Federal Ministry of the Interior and Community (checked September 2026).
- EUR 45,300: Standard minimum gross annual salary threshold for EU Blue Card in Germany, 2024, German Federal Ministry of the Interior and Community (checked September 2026).
- USD 350: Foreign engineering credential evaluation fee, 2024, NCEES (checked September 2026).
- USD 248: Course-by-course document evaluation fee, 2024, World Education Services (WES) (checked September 2026).
- GBP 49.50: Statement of Comparability fee (excluding VAT), 2024, UK ENIC (checked September 2026).
- GBP 38,700: Minimum gross annual salary threshold for Skilled Worker Visa, 2024, UK Home Office (checked September 2026).
- UZS 75,000: Document apostille state service fee (20% of 1 BCA), 2024, Ministry of Higher Education, Science and Innovation of the Republic of Uzbekistan (checked September 2026).
- UZS 375,000: Base Calculating Amount (BCA) in Uzbekistan, 2024, Ministry of Justice of the Republic of Uzbekistan (checked September 2026).
- 0.38: Mean occupational generative AI automation exposure score (on a 0.0 to 1.0 scale) for ISCO-08 Unit Group 1321 (Manufacturing Managers), 2025, International Labour Organization / NASK Working Paper 140 (checked September 2026).
- 0.52: Task exposure score for controlling the preparation of production records and reports under ISCO-08 1321, 2025, ILO / NASK Working Paper 140 (checked September 2026).
- 0.51: Task exposure score for establishing and managing budgets and monitoring production costs under ISCO-08 1321, 2025, ILO / NASK Working Paper 140 (checked September 2026).
- 0.485: Task exposure score for planning production details in terms of quality, quantity, cost, and labor under ISCO-08 1321, 2025, ILO / NASK Working Paper 140 (checked September 2026).
- 0.44: Task exposure score for determining and implementing production strategies and policies under ISCO-08 1321, 2025, ILO / NASK Working Paper 140 (checked September 2026).
- 0.435: Task exposure score for consulting with and informing other managers about production matters under ISCO-08 1321, 2025, ILO / NASK Working Paper 140 (checked September 2026).
- 0.405: Task exposure score for identifying business opportunities and products to be manufactured under ISCO-08 1321, 2025, ILO / NASK Working Paper 140 (checked September 2026).
- 0.35: Task exposure score for overseeing quotes and contracts with customers and suppliers under ISCO-08 1321, 2025, ILO / NASK Working Paper 140 (checked September 2026).
- 0.3275: Task exposure score for overseeing selection, training, and performance of staff under ISCO-08 1321, 2025, ILO / NASK Working Paper 140 (checked September 2026).
- 0.325: Task exposure score for controlling plant operation, quality, maintenance, and operating hours under ISCO-08 1321, 2025, ILO / NASK Working Paper 140 (checked September 2026).
- 0.315: Task exposure score for researching and implementing statutory and environmental requirements under ISCO-08 1321, 2025, ILO / NASK Working Paper 140 (checked September 2026).
- 0.265: Task exposure score for coordinating occupational health and safety requirements under ISCO-08 1321, 2025, ILO / NASK Working Paper 140 (checked September 2026).
- 0.1675: Task exposure score for overseeing acquisition and installation of new plant and equipment under ISCO-08 1321, 2025, ILO / NASK Working Paper 140 (checked September 2026).
- 10%: Estimated upper bound of whole-job automatable potential for corporate and manufacturing managers, 2023, OECD Employment Outlook (checked September 2026).
- 30%: Projected net employment growth for robotics engineers and automation specialists, 2023, World Economic Forum Future of Jobs Report (checked September 2026).
- 1,000: Number of industrial robots per 10,000 manufacturing workers in South Korea, 2023, International Federation of Robotics (checked September 2026).
- 45%: Global share of industrial robots produced by Japanese manufacturers, 2023, International Federation of Robotics (checked September 2026).
- 12: Minimum cumulative years of post-graduate engineering and managerial experience required for director appointment, 2024, industry hiring standards (checked September 2026).
- 3 to 5: Years of senior engineering management or architect experience required prior to headship, 2024, OEM job descriptions (checked September 2026).
- 45 to 55: Standard weekly working hours during regular operations, 2024, industry survey data (checked September 2026).
- 60 to 70: Weekly working hours during plant commissioning and line changeovers, 2024, industry practice (checked September 2026).
- 5%: Share of daily working time spent on physical robot interaction, 2024, occupational task analysis (checked September 2026).
- 45%: Share of daily working time spent on CAPEX, vendor contracts, proposals, and board presentations, 2024, occupational task analysis (checked September 2026).
- 30%: Share of daily working time spent on people leadership and team allocation, 2024, occupational task analysis (checked September 2026).
- 20%: Share of daily working time spent on plant audits, FAT escalations, and safety sign-offs, 2024, occupational task analysis (checked September 2026).
- 20% to 40%: Share of annual working schedule spent traveling to supplier and plant sites, 2024, industry job profiles (checked September 2026).
- 75%: Percentage of multinational industrial employers preferring an M.Sc., MBA, or MEM for director positions, 2024, industry hiring data (checked September 2026).
- 0%: Viability of remote work for this occupation, 2024, occupational analysis (checked September 2026).
- 4: Length in years of undergraduate engineering programs, 2024, university regulations (checked September 2026).
- 2: Length in years of master programs (1.5 years in Poland, 1 year in the UK), 2024, university regulations (checked September 2026).
- 120: Number of ECTS credits required in German master programs, 2024, European Higher Education Area (checked September 2026).
- 90: Number of ECTS credits required in Polish master programs, 2024, European Higher Education Area (checked September 2026).
- 5 to 10: Processing time in working days for apostille in Uzbekistan, 2024, my.gov.uz (checked September 2026).
- 18: Duration in months of post-study jobseeker visa in Germany, 2024, Federal Foreign Office Germany (checked September 2026).

### (12) UNVERIFIED — DO NOT CLAIM
- UNVERIFIED: Exact headcount of Uzbek citizens working as Head of Automation or Director of Robotics abroad. No national or international statistical agency disaggregates executive engineering leadership by Uzbek nationality.
- UNVERIFIED: Any claim that a foreign employer will sponsor a candidate directly from Uzbekistan for an executive Head of Automation vacancy. Global manufacturers hire for this level from established domestic managers or internal talent pipelines possessing verified local safety liability track records.
- EVALUATION OF MAP CLAIMS:
  - Claim: "the day: Butun korxona robot parki — capex va jamoa."
    STATUS: CONFIRMED. The core function of a Head of Automation is enterprise robotics fleet governance, managing multi-million-dollar capital expenditure budgets, and leading the automation and controls engineering organization.
  - Claim: "what you need: 12+ yil. Plant + IT tajribasi."
    STATUS: CONFIRMED. Directing factory automation requires at least 12 years of progressive engineering experience, bridging operational technology (plant PLCs, robotics, SCADA) and information technology (MES, ERP, industrial cybersecurity).
  - Claim: "where you can work: Manufacturing HQ qabul davlatida."
    STATUS: CONFIRMED. Technological roadmaps and capital procurement decisions are concentrated at corporate manufacturing headquarters or major regional assembly hubs in primary destination countries.
  - Claim: "English: C1."
    STATUS: CONFIRMED for global corporate communication and multi-vendor coordination; however, local destination language fluency (German B2/C1 in Germany, Japanese JLPT N2/N1 in Japan, Korean TOPIK 4/5 in South Korea) is strictly required for managing shop-floor personnel and local regulatory compliance.
  - Claim: "time to first paycheck: Architect dan ~3 yil"
    STATUS: PARTIALLY MISLEADING. Transitioning from an established Automation Architect or Senior Engineering Manager into a department head standardly takes 3 to 5 years (matching the ~3 year estimate). However, the first paycheck in the career occurs at year 0 upon graduating from university as a junior controls engineer, not 3 years after becoming an architect.

### (13) SOURCES
1. U.S. Bureau of Labor Statistics (BLS). Occupational Employment and Wage Statistics (OEWS): Architectural and Engineering Managers (SOC 11-9041). May 2023. https://www.bls.gov/oes/current/oes119041.htm (PRIMARY)
2. U.S. Bureau of Labor Statistics (BLS). Occupational Employment and Wage Statistics (OEWS): Industrial Production Managers (SOC 11-3051). May 2023. https://www.bls.gov/oes/current/oes113051.htm (PRIMARY)
3. Bundesagentur für Arbeit (Germany). Entgeltatlas: Führungskräfte - Mechatronik und Automatisierungstechnik (KldB 26194). 2024. https://entgeltatlas.arbeitsagentur.de (PRIMARY)
4. Office for National Statistics (UK). Annual Survey of Hours and Earnings (ASHE): Table 14.7a - Earnings and hours worked by occupation (SOC 2020 code 1121 Production managers and directors in manufacturing). 2024. https://www.ons.gov.uk/employmentandlabourmarket/peopleinwork/earningsandworkinghours/datasets/occupation4digitsoc2020ashetable14 (PRIMARY)
5. Ministry of Health, Labour and Welfare (Japan). Basic Survey on Wage Structure (Chingin Kōzō Kihon Tōkei Chōsa). 2023. https://www.e-stat.go.jp (PRIMARY)
6. International Labour Organization (ILO) and NASK. Generative AI and Jobs: A Refined Global Index of Occupational Exposure (Working Paper 140). 2025. https://www.ilo.org/publications/generative-ai-and-jobs-refined-global-index-occupational-exposure (PRIMARY)
7. International Federation of Robotics (IFR). World Robotics 2023 - Industrial Robots. 2023. https://ifr.org/worldrobotics (PRIMARY)
8. Turin Polytechnic University in Tashkent (TTPU). Undergraduate Tuition Fees and Admission Regulations. 2024. https://turin.uz (PRIMARY)
9. Ministry of Higher Education, Science and Innovation of the Republic of Uzbekistan. State University Tuition Fee Schedules for the 2024/2025 Academic Year. 2024. https://edu.uz (PRIMARY)
10. Inha University in Tashkent (IUT). Undergraduate Admissions and Tuition Fee Regulations. 2024. https://inha.uz (PRIMARY)
11. Technical University of Munich (TUM). Master of Science in Robotics, Cognition, Intelligence: Program Fees and Overview. 2024. https://www.tum.de/en/studies/degree-programs/detail/robotics-cognition-intelligence-master-of-science-msc (PRIMARY)
12. RWTH International Academy. Master of Science in Robotic Systems Engineering: Program Structure and Fees. 2024. https://www.academy.rwth-aachen.de/en/education-programs/masters-degrees/msc-robotic-systems-engineering (PRIMARY)
13. Carnegie Mellon University (CMU). Master of Science in Robotic Systems Development (MRSD) Program Overview. 2024. https://mrsd.ri.cmu.edu (PRIMARY)
14. Purdue University. Division of Financial Aid: Graduate Tuition and Fees 2024/2025. 2024. https://www.purdue.edu/dfa/cost/ (PRIMARY)
15. Korea Advanced Institute of Science and Technology (KAIST). Graduate Admissions and Tuition Schedules. 2024. https://www.kaist.ac.kr (PRIMARY)
16. Warsaw University of Technology (Politechnika Warszawska). International Student Tuition Fees 2024/2025. 2024. https://www.pw.edu.pl (PRIMARY)
17. University of Warwick. MSc Manufacturing Systems Engineering and Management Course Fees 2024/2025. 2024. https://warwick.ac.uk/fac/sci/wmg/education/wmgmasters/courses/msem/ (PRIMARY)
18. German Federal Ministry of the Interior and Community (BMI). EU Blue Card Salary Thresholds and Requirements. 2024. https://www.make-it-in-germany.com/en/visa-residence/types/eu-blue-card (PRIMARY)
19. Central Office for Foreign Education (ZAB) / Kultusministerkonferenz (Germany). Statement of Comparability for Foreign Higher Education Qualifications. 2024. https://www.kmk.org/zab/zeugnisbewertung.html (PRIMARY)
20. UK Home Office. Skilled Worker Visa: Eligible Occupations and Codes. 2024. https://www.gov.uk/government/publications/skilled-worker-visa-eligible-occupations (PRIMARY)
21. ECCTIS / UK ENIC. Statement of Comparability Service Fees. 2024. https://www.ecctis.com (PRIMARY)
22. National Council of Examiners for Engineering and Surveying (NCEES). Credentials Evaluations for Foreign Licensure Candidates. 2024. https://ncees.org/credentials-evaluations/ (PRIMARY)
23. World Economic Forum (WEF). The Future of Jobs Report 2023. 2023. https://www.weforum.org/publications/the-future-of-jobs-report-2023/ (SECONDARY)
24. Organisation for Economic Co-operation and Development (OECD). OECD Employment Outlook 2023: Artificial Intelligence and the Labour Market. 2023. https://www.oecd.org/employment/outlook/ (SECONDARY)

### (14) AUTOMATION EXPOSURE
Occupational classification index lookup:
- Primary ISCO-08 group: 1321 (Manufacturing Managers)
- Secondary ISCO-08 group: 1223 (Research and Development Managers)

Official exposure indices and scores:
- International Labour Organization (ILO) / NASK Generative AI Occupational Exposure Index (ILO Working Paper 140, 2025):
  - ISCO-08 1321 (Manufacturing Managers): Mean occupational automation exposure score of 0.38 on a 0.0 to 1.0 scale.
  - Exposure classification: Categorized in the Minimal Exposure band (the lowest tier of exposure in the ILO framework). The index explicitly evaluates task-level exposure and augmentation potential rather than net job elimination. Out of nearly 30,000 tasks evaluated under ISCO-08, core managerial, physical commissioning, and regulatory responsibilities show strong resilience against automation.
- OECD Automation Risk Estimates (OECD Employment Outlook, 2023):
  - Probability of total automation for manufacturing and operational managerial roles: Under 10%. Leadership in physical manufacturing is characterized by high operational complexity, non-routine negotiation, and physical plant accountability.
- World Economic Forum Future of Jobs Survey (2023):
  - Robotics and automation leadership roles are projected to grow by 30% between 2023 and 2027, driven by global supply chain restructuring, manufacturing reshoring, and warehouse automation.

Task-by-task exposure analysis under ISCO-08 1321:
- Exposed tasks (augmented by AI, not eliminated):
  - Controlling the preparation of production records and reports (task score: 0.52, Medium risk): Large language models and automated reporting dashboards parse shift logs, generate executive downtime summaries, and compile preliminary plant performance reports.
  - Establishing and managing budgets and monitoring costs (task score: 0.51, Medium risk): Predictive financial algorithms and enterprise ERP tools automate variance calculations and project budget burn rates.
  - Planning details of production activities in terms of output quality, quantity, and cost (task score: 0.485, Low risk): Advanced AI planning algorithms generate initial scheduling optimizations and capacity models.
  - Determining production strategies and policies (task score: 0.44, Low risk): Strategic simulation tools model multiple factory expansion scenarios.
  - Consulting with and informing other managers about production matters (task score: 0.435, Low risk): Automated summaries assist in inter-departmental communication.
  - Identifying business opportunities and products to be manufactured (task score: 0.405, Low risk): Market intelligence tools synthesize manufacturing feasibility data.
- Non-exposed tasks (retained by human leadership):
  - Overseeing the acquisition and installation of new plant and equipment (task score: 0.1675, Very Low risk): Physical Factory Acceptance Testing, equipment mechanical verification, and buyoff inspections on the factory floor cannot be automated.
  - Coordinating the implementation of occupational health and safety requirements (task score: 0.265, Low risk): Legal accountability for life-safety interlocks and compliance under ISO 13849-1 cannot be transferred to AI systems.
  - Researching and implementing regulatory and statutory requirements (task score: 0.315, Low risk): Direct interaction with labor inspectors and regulatory authorities requires human representation.
  - Controlling operation of production plant, quality, and maintenance (task score: 0.325, Low risk): Hands-on troubleshooting of systemic physical bottlenecks on the plant floor requires human situational judgment.
  - Overseeing the selection, training, and performance of staff (task score: 0.3275, Low risk): Mentoring engineering managers, hiring key personnel, and resolving organizational conflicts require direct human emotional intelligence.
  - Overseeing quotes and establishing contracts with suppliers (task score: 0.35, Low risk): Commercial negotiations with tier-1 robotics vendors and contract dispute resolutions demand strategic human leadership."""

words = text.split()
print("Word count:", len(words))
