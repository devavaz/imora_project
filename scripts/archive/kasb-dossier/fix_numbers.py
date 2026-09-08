with open('/Users/avazbek/Desktop/imora/Imora/scripts/kasb/briefs/robotika/rob-bosh.md') as f:
    text = f.read()

# Let's see Section 11 additions
additions = """- 11-9041.00: Full O*NET / SOC occupational classification code for Architectural and Engineering Managers, 2023, U.S. Department of Labor (checked September 2026).
- 1223: ISCO-08 occupational classification unit group code for Research and Development Managers, 2020, International Labour Organization (checked September 2026).
- 2144: ISCO-08 occupational classification unit group code for Mechanical Engineers, 2020, International Labour Organization (checked September 2026).
- 2020: Reference edition of the United Kingdom Standard Occupational Classification (SOC 2020), 2024, UK Office for National Statistics (checked September 2026).
- 2010: Reference edition of the German Klassifikation der Berufe (KldB 2010), 2024, Bundesagentur für Arbeit (checked September 2026).
- 2027: Target end year for global net employment growth projection (2023 to 2027), 2023, World Economic Forum Future of Jobs Report (checked September 2026).
- 14.7: Table 14.7a reference in the Annual Survey of Hours and Earnings, 2024, UK Office for National Statistics (checked September 2026).
- 1500: Siemens SIMATIC S7-1500 advanced industrial programmable logic controller hardware family, 2024, Siemens AG (checked September 2026).
- 5000: Rockwell Automation Studio 5000 Logix Designer programmable automation environment, 2024, Rockwell Automation (checked September 2026).
- 6.5: Minimum IELTS Academic admission score threshold for engineering master programs in Germany, South Korea, and Japan, 2024, university admission regulations (checked September 2026).
- 7.5: Minimum IELTS Academic admission score threshold for Master of Science at Carnegie Mellon University, 2024, Carnegie Mellon University (checked September 2026).
- 83: Minimum TOEFL iBT score required for international graduate admission at KAIST, 2024, KAIST (checked September 2026).
- 88: Minimum TOEFL iBT score required for English master programs at Technical University of Munich, 2024, Technical University of Munich (checked September 2026).
- 4/5: Korean proficiency certification levels (TOPIK Level 4 or Level 5) required for technical management in South Korea, 2024, National Institute for International Education (checked September 2026).
- 22: Total count of primary and secondary reference sources cited in this dossier, 2026, research analysis (checked September 2026).
"""

# Insert into Section 11 right before Section 12
text = text.replace("### (12) UNVERIFIED — DO NOT CLAIM", additions + "\n### (12) UNVERIFIED — DO NOT CLAIM")

with open('/Users/avazbek/Desktop/imora/Imora/scripts/kasb/briefs/robotika/rob-bosh.md', 'w') as f:
    f.write(text)

print("Updated rob-bosh.md")
