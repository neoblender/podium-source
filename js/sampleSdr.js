// ============================================================================
// Cadence Clinical · Podium Source — Sample CDISC USDM v3 / DDF Study Vaults
// Demonstrates BOTH entry paths:
// 1. Filed from Podium Protocol + Investigator's Brochure (ONC-301)
// 2. Uploaded In-House Protocol + IB + Amendment 1 directly (IMM-204)
// ============================================================================

window.PS_SAMPLES = (function () {
  function getSampleSdrStudies() {
    return [
      {
        id: 'sdr-onc-301',
        code: 'ONC-301',
        studyName: 'AURORA-3',
        title: 'A Phase III, Randomized, Open-Label Study of APEX-301 (B7-H4 ADC) vs. Docetaxel in 2L+ Recurrent/Metastatic NSCLC',
        sponsor: 'Apex BioTherapeutics',
        cro: 'Global Clinical Partners',
        phase: 'Phase III',
        therapeuticArea: 'Oncology',
        indication: '2L+ Recurrent/Metastatic Non-Small Cell Lung Cancer (NSCLC)',
        interventionalModel: 'Parallel Assignment',
        blinding: 'Open-Label (with Blinded Independent Central Review [BICR])',
        randomizationRatio: '1:1 Stratified',
        stratificationFactors: [
          'Histology (Non-squamous vs. Squamous)',
          'Best response to prior anti-PD-(L)1 (CR/PR vs. SD/PD)',
          'Baseline treated brain metastases (Yes vs. No)'
        ],
        sampleSizeN: 440,
        targetSites: 65,
        plannedCountries: ['United States', 'Canada', 'Germany', 'United Kingdom', 'Spain', 'France', 'Poland', 'Japan', 'South Korea', 'Australia', 'Brazil'],
        targetLpiDate: '2028-05-30',
        originMode: 'Published from Podium Protocol + Uploaded IB',
        activeProtocolVersion: 'v1.0 Final Locked',
        activeIbVersion: 'IB Edition 4.0',
        usdmStatus: 'Verified USDM v3.0 Baseline',
        sourceDocuments: [
          {
            id: 'sdoc-1',
            docCategory: 'Protocol',
            versionLabel: 'Protocol v1.0 (Final Locked)',
            fileName: 'ONC-301_Protocol_v1.0_Final.docx',
            sourceOrigin: 'Podium Protocol Auto-File',
            uploadedAt: '2026-11-28',
            active: true,
            notes: 'Filed automatically upon Protocol Lock in Podium Protocol — 100% SoA/Body QC verified.'
          },
          {
            id: 'sdoc-2',
            docCategory: "Investigator's Brochure (IB)",
            versionLabel: 'IB Edition 4.0 (Current RSI)',
            fileName: 'APEX-301_Investigators_Brochure_Ed4.0.pdf',
            sourceOrigin: 'Sponsor Regulatory Upload',
            uploadedAt: '2026-11-29',
            active: true,
            notes: 'Includes updated N=218 pooled safety dataset, Reference Safety Information (Section 7.4), ILD management algorithm, and -80°C stability.'
          }
        ],
        objectivesAndEstimands: [
          {
            id: 'oe-1',
            level: 'Primary',
            objective: 'To demonstrate superior progression-free survival of APEX-301 vs. docetaxel.',
            endpoint: 'Progression-Free Survival (PFS) by BICR per RECIST v1.1',
            estimandPopulation: 'Intent-to-Treat (ITT) randomized patients (N=440)',
            intercurrentEventStrategy: 'Treatment policy for treatment discontinuation; hypothetical/censoring rules per FDA oncology guidance for new anticancer therapy',
            summaryMeasure: 'Stratified Hazard Ratio (HR) via Cox model & log-rank test (2-sided alpha = 0.01)'
          },
          {
            id: 'oe-2',
            level: 'Primary',
            objective: 'To demonstrate superior overall survival of APEX-301 vs. docetaxel.',
            endpoint: 'Overall Survival (OS) from randomization to death due to any cause',
            estimandPopulation: 'Intent-to-Treat (ITT) randomized patients (N=440)',
            intercurrentEventStrategy: 'Treatment policy strategy regardless of subsequent anticancer therapy',
            summaryMeasure: 'Stratified Hazard Ratio (HR) with graphical alpha recycling (2-sided alpha = 0.04)'
          },
          {
            id: 'oe-3',
            level: 'Secondary',
            objective: 'To evaluate confirmed tumor response, CNS activity, and symptom tolerability.',
            endpoint: 'Confirmed ORR & DoR by BICR; CNS ORR; Time to Deterioration in EORTC QLQ-C30 / NSCLC-SAQ',
            estimandPopulation: 'Response-evaluable & PRO-evaluable populations',
            intercurrentEventStrategy: 'Composite / While-on-treatment for PROs',
            summaryMeasure: 'Clopper-Pearson 95% CI, Kaplan-Meier median DoR, MMRM / Cox TTD'
          }
        ],
        arms: [
          { name: 'Arm A: APEX-301 Experimental', type: 'Experimental', regimen: 'APEX-301 5.4 mg/kg IV infusion over 90 min (60 min C2+) on Day 1 of each 21-day cycle (Q3W)' },
          { name: 'Arm B: Docetaxel Control', type: 'Active Comparator', regimen: 'Docetaxel 75 mg/m2 IV infusion over 60 min on Day 1 of each 21-day cycle (Q3W)' }
        ],
        epochs: ['Screening (Day -28 to -1)', 'Q3W Treatment Period (Until BICR PD)', 'End of Treatment (+7d)', 'Safety Follow-Up (+30d)', 'Long-Term Survival (Q12W)'],
        soa: {
          visits: [
            { id: 'v1', label: 'Screening', window: 'D-28 to -1' },
            { id: 'v2', label: 'C1D1', window: 'Day 1' },
            { id: 'v3', label: 'C1D8', window: 'D8 +/-2d' },
            { id: 'v4', label: 'C2D1', window: 'D22 +/-3d' },
            { id: 'v5', label: 'Week 6 Scan', window: 'D42 +/-7d' },
            { id: 'v6', label: 'C3+ D1', window: 'Q21d +/-3d' },
            { id: 'v7', label: 'EOT', window: '+7d' }
          ],
          rows: [
            { proc: 'Informed Consent & Demography', sdtmDomain: 'DM / DS', formOid: 'FRM_DM_IC', cells: ['X', '', '', '', '', '', ''] },
            { proc: 'Vital Signs, Weight & Resting SpO2', sdtmDomain: 'VS', formOid: 'FRM_VS_SPO2', cells: ['X', 'X', 'X', 'X', '', 'X', 'X'] },
            { proc: 'Triplicate 12-Lead ECG (QTcF)', sdtmDomain: 'EG', formOid: 'FRM_EG_TRIP', cells: ['X', 'X', '', 'X', '', 'X', 'X'] },
            { proc: 'Central Hematology & Chemistry', sdtmDomain: 'LB', formOid: 'FRM_LB_SAFE', cells: ['X', 'X', 'X', 'X', '', 'X', 'X'] },
            { proc: 'Archival FFPE / Optional Biopsy (B7-H4 IHC)', sdtmDomain: 'MI / MB', formOid: 'FRM_MI_B7H4', cells: ['X', '', '', '', 'Opt', '', ''] },
            { proc: 'PK & Anti-Drug Antibody (ADA) Sampling', sdtmDomain: 'PC / IS', formOid: 'FRM_PC_ADA', cells: ['', 'X', 'X', 'X', '', 'X', 'X'] },
            { proc: 'CT/MRI Tumor & Chest HRCT (BICR)', sdtmDomain: 'TU / TR / RS', formOid: 'FRM_RECIST_BICR', cells: ['X', '', '', '', 'X', 'Q6W', 'X'] },
            { proc: 'EORTC QLQ-C30 & NSCLC-SAQ ePRO', sdtmDomain: 'QS', formOid: 'FRM_QS_EPRO', cells: ['X', 'X', '', 'X', '', 'X', 'X'] },
            { proc: 'IV Study Drug Administration', sdtmDomain: 'EX', formOid: 'FRM_EX_INF', cells: ['', 'X', '', 'X', '', 'X', ''] }
          ]
        },
        biomedicalConcepts: [
          { code: 'C105585', domain: 'TU/RS', name: 'RECIST v1.1 Tumor Response Assessment', specimenOrModality: 'Contrast CT / MRI (BICR)' },
          { code: 'C62085', domain: 'VS', name: 'Peripheral Capillary Oxygen Saturation (SpO2)', specimenOrModality: 'Pulse Oximetry (ILD Screening)' },
          { code: 'C117756', domain: 'EG', name: 'Fridericia Corrected QT Interval (QTcF)', specimenOrModality: 'Central 12-Lead Triplicate ECG' },
          { code: 'C184722', domain: 'MI', name: 'B7-H4 Membrane H-Score Expression', specimenOrModality: 'FFPE Tumor Slide (CDx IHC)' },
          { code: 'C78504', domain: 'PC', name: 'Total ADC, Conjugated & Free Payload PK', specimenOrModality: 'K2EDTA Plasma' }
        ],
        eligibility: {
          inclusion: [
            'Age >= 18 years with Stage IIIB/IIIC (inoperable) or Stage IV NSCLC.',
            'Radiographic progression on/after 1 prior platinum regimen and 1 prior anti-PD-(L)1 therapy.',
            'Measurable disease per RECIST v1.1 by BICR and ECOG PS 0–1.',
            'Archival FFPE tumor tissue (<=24 months, >=10 unstained slides) or optional fresh biopsy.'
          ],
          exclusion: [
            'Actionable EGFR, ALK, or ROS1 alterations unless progressed on approved targeted TKI.',
            'History of non-infectious ILD/pneumonitis requiring steroids, or suspected ILD on baseline HRCT.',
            'Prior docetaxel or topoisomerase-I payload ADC.',
            'Treated CNS metastases unless neurologically stable >=7 days post-SRS (<=10 mg/d prednisone).',
            'QTcF > 470 ms or LVEF < 50%.'
          ]
        },
        ibIntelligence: {
          ibVersion: 'IB Edition 4.0 ( APEX-301 Pooled N = 218 )',
          mechanismAndPkSummary: 'Humanized IgG1 monoclonal antibody conjugated via cleavable peptide linker to topoisomerase-I inhibitor payload (DAR ~4). Terminal ADC half-life ~6.4 days; free payload metabolized primarily via CYP3A4 and UGT1A1.',
          ipStorageAndPreparation: 'Lyophilized vials stored frozen at -80°C +/- 10°C protected from light. Reconstituted in 5% Dextrose ONLY (incompatible with 0.9% NaCl); administer within 4 hours at room temp using 0.2-micron in-line PES filter.',
          prohibitedConMedsFromDdi: [
            'Strong CYP3A4 inhibitors (ketoconazole, itraconazole, clarithromycin, ritonavir) — >=14d washout (increases free payload AUC ~2.1x)',
            'Strong Dual CYP3A4 / P-gp inducers (rifampin, carbamazepine, St. John\'s Wort)',
            'Live attenuated vaccines within 30 days prior to C1D1 through 90 days post-last dose'
          ],
          icfCoreRiskSummary: 'Key risks required in Master ICF Section "What are the possible side effects?": Common (>20%): nausea, fatigue, neutropenia, anemia, alopecia, stomatitis. Serious / Potentially Life-Threatening: Interstitial Lung Disease (ILD)/pneumonitis (5.5%, including 0.9% fatal events — report new cough, fever, or shortness of breath immediately), febrile neutropenia (4.1%), infusion-related reactions (8.2%), and embryo-fetal toxicity (7-month female / 4-month male contraception required).',
          rsiExpectedSars: [
            { soc: 'Respiratory, thoracic & mediastinal', preferredTerm: 'Pneumonitis / Interstitial Lung Disease', expectedRate: '5.5%', managementRule: 'Hold at Grade 1 + urgent HRCT & pulmonology consult; permanently discontinue at Grade >=2' },
            { soc: 'Blood & lymphatic system', preferredTerm: 'Neutropenia / Febrile Neutropenia', expectedRate: '34.0% / 4.1%', managementRule: 'Hold until ANC >=1.5 x 10^9/L; reduce to 4.4 mg/kg on recurrence; G-CSF permitted post-Cycle 1' },
            { soc: 'Gastrointestinal disorders', preferredTerm: 'Stomatitis / Mucosal Inflammation', expectedRate: '22.5%', managementRule: 'Prophylactic steroid mouthwash recommended starting C1D1' },
            { soc: 'Injury, poisoning & procedural', preferredTerm: 'Infusion-Related Reaction (IRR)', expectedRate: '8.2%', managementRule: 'Premedicate with acetaminophen + H1/H2 blocker; interrupt & slow rate 50% for Grade 1–2' }
          ]
        },
        operationalRequirements: {
          centralImaging: true,
          coldChainMinus80: true,
          unblindedPharmacist: false,
          specialtyBiopsyLab: true,
          ecoaProDevices: true,
          companionDiagnostic: true
        },
        amendmentDiff: {
          comparedVersions: 'Baseline Protocol v1.0 + IB Ed. 3.0  vs.  Protocol v1.0 + IB Ed. 4.0 Update',
          summary: 'IB Edition 4.0 added strong CYP3A4 inhibitor washout requirement, updated ILD expected incidence from 4.1% to 5.5% in RSI, and mandated 5% Dextrose diluent incompatibility warning.',
          structuredDiffs: [
            { domain: 'IB Reference Safety Info', changeType: 'Modified', before: 'Pneumonitis RSI expected rate: 4.1%', after: 'Pneumonitis RSI expected rate: 5.5% + prophylactic SpO2 at every cycle' },
            { domain: 'Dosing & IP', changeType: 'Added', before: 'Standard IV diluent per Pharmacy Manual', after: '5% Dextrose ONLY (0.9% NaCl causes aggregation) + 0.2-micron PES filter' },
            { domain: 'Eligibility', changeType: 'Added', before: 'No explicit CYP3A4 washout', after: 'Prohibit strong CYP3A4 inhibitors within 14 days prior to C1D1' }
          ],
          downstreamImpacts: [
            { targetSystem: 'Master ICF & IRB Re-Consent', severity: 'high', actionRequired: 'Update Master ICF Pulmonary Risk incidence to 5.5% prior to initial EU/US IRB submissions.' },
            { targetSystem: 'Central Lab / Pharmacy Manual', severity: 'high', actionRequired: 'Add bold 0.9% NaCl incompatibility warning & 0.2-micron PES filter spec in Pharmacy Manual Section 4.' },
            { targetSystem: 'EDC / eCRF Build', severity: 'medium', actionRequired: 'Add CYP3A4 inhibitor flag on Concomitant Medications (CM) edit check and Resting SpO2 field on FRM_VS_SPO2.' },
            { targetSystem: 'Podium Activate SSU Gates', severity: 'medium', actionRequired: 'Verify site -80°C freezer calibration and 0.2-micron PES filter availability before site greenlight.' }
          ]
        }
      },
      {
        id: 'sdr-imm-204',
        code: 'IMM-204',
        studyName: 'CLARITY-UC',
        title: 'A Phase IIb, Randomized, Double-Blind, Placebo-Controlled Dose-Ranging Study of Oral BHZ-204 in Moderate-to-Severe Ulcerative Colitis',
        sponsor: 'BioHorizon Immunology',
        cro: 'Global Clinical Partners',
        phase: 'Phase II',
        therapeuticArea: 'Immunology',
        indication: 'Moderate-to-Severe Active Ulcerative Colitis',
        interventionalModel: 'Parallel 4-Arm Dose-Ranging',
        blinding: 'Double-Blind (Sponsor, Investigator, Patient & Central Endoscopy Reader)',
        randomizationRatio: '1:1:1:1',
        stratificationFactors: ['Prior advanced biologic/JAK therapy exposure (Yes vs. No)', 'Baseline oral corticosteroid use (Yes vs. No)'],
        sampleSizeN: 240,
        targetSites: 55,
        plannedCountries: ['United States', 'Canada', 'Poland', 'Germany', 'Czechia', 'Spain', 'United Kingdom', 'Italy'],
        targetLpiDate: '2028-01-15',
        originMode: 'In-House Protocol + IB Uploaded Directly',
        activeProtocolVersion: 'Protocol v2.0 (Amendment 1)',
        activeIbVersion: 'IB Edition 3.0',
        usdmStatus: 'Verified USDM v3.0 (Amendment 1 Synced)',
        sourceDocuments: [
          {
            id: 'sdoc-imm-1',
            docCategory: 'Protocol',
            versionLabel: 'Protocol v1.0 (Original In-House Word)',
            fileName: 'IMM-204_InHouse_Protocol_v1.0.docx',
            sourceOrigin: 'Direct Sponsor Upload (In-House Written)',
            uploadedAt: '2026-10-18',
            active: false,
            notes: 'Original in-house medical writing protocol digitized into USDM baseline.'
          },
          {
            id: 'sdoc-imm-2',
            docCategory: 'Protocol Amendment',
            versionLabel: 'Protocol v2.0 (Global Amendment 1)',
            fileName: 'IMM-204_Protocol_v2.0_Amend1.docx',
            sourceOrigin: 'Direct Sponsor Upload',
            uploadedAt: '2026-11-25',
            active: true,
            notes: 'Extended Screening window from 21d to 35d for central endoscopy turnaround and added Week 6 Fecal Calprotectin.'
          },
          {
            id: 'sdoc-imm-3',
            docCategory: "Investigator's Brochure (IB)",
            versionLabel: 'IB Edition 3.0',
            fileName: 'BHZ-204_IB_Edition_3.0.pdf',
            sourceOrigin: 'Direct Sponsor Upload',
            uploadedAt: '2026-10-18',
            active: true,
            notes: 'Phase I SAD/MAD + 13-week GLP chronic toxicology & Herpes Zoster monitoring guidance.'
          }
        ],
        objectivesAndEstimands: [
          {
            id: 'oe-imm-1',
            level: 'Primary',
            objective: 'To evaluate the dose-response and induction efficacy of BHZ-204 vs. placebo at Week 12.',
            endpoint: 'Clinical Remission at Week 12 per 3-component Modified Mayo Score (MMS)',
            estimandPopulation: 'Full Analysis Set (FAS, N=240)',
            intercurrentEventStrategy: 'Composite strategy: rescue UC medication, colectomy, or steroid increase counted as non-remitter',
            summaryMeasure: 'MCP-Mod dose-response test + Mantel-Haenszel risk difference'
          }
        ],
        arms: [
          { name: 'BHZ-204 25 mg QD', type: 'Experimental', regimen: 'Oral tablet QD for 12 weeks' },
          { name: 'BHZ-204 75 mg QD', type: 'Experimental', regimen: 'Oral tablet QD for 12 weeks' },
          { name: 'BHZ-204 150 mg QD', type: 'Experimental', regimen: 'Oral tablet QD for 12 weeks' },
          { name: 'Placebo QD', type: 'Placebo Comparator', regimen: 'Matching oral tablet QD for 12 weeks' }
        ],
        epochs: ['Screening (Day -35 to -1)', '12-Week Double-Blind Induction', '40-Week Maintenance Extension', 'Safety Follow-Up (+28d)'],
        soa: {
          visits: [
            { id: 'u1', label: 'Screening', window: 'D-35 to -1' },
            { id: 'u2', label: 'Week 0 (Rand)', window: 'Day 1' },
            { id: 'u3', label: 'Week 2', window: 'D14 +/-2d' },
            { id: 'u4', label: 'Week 6', window: 'D42 +/-3d' },
            { id: 'u5', label: 'Week 12', window: 'D84 +/-5d' }
          ],
          rows: [
            { proc: 'Informed Consent & Eligibility', sdtmDomain: 'DM / IE', formOid: 'FRM_DM_IE', cells: ['X', 'X', '', '', ''] },
            { proc: 'Daily Stool, Bleeding & Urgency eDiary', sdtmDomain: 'QS', formOid: 'FRM_QS_DIARY', cells: ['X', 'X', 'X', 'X', 'X'] },
            { proc: 'Video Endoscopy + Mucosal Biopsy (Central)', sdtmDomain: 'PR / MI', formOid: 'FRM_ENDO_CENTRAL', cells: ['X', '', '', '', 'X'] },
            { proc: 'Fecal Calprotectin & hsCRP', sdtmDomain: 'LB', formOid: 'FRM_LB_FCALP', cells: ['X', 'X', 'X', 'X', 'X'] },
            { proc: 'Hematology, Liver Panel & Lipid Profile', sdtmDomain: 'LB', formOid: 'FRM_LB_CHEM', cells: ['X', 'X', 'X', 'X', 'X'] }
          ]
        },
        biomedicalConcepts: [
          { code: 'C171482', domain: 'QS/RS', name: 'Modified Mayo Score (3-Component)', specimenOrModality: 'eDiary + Blinded Central Endoscopy' },
          { code: 'C82006', domain: 'LB', name: 'Fecal Calprotectin Concentration', specimenOrModality: 'Stool Specimen' },
          { code: 'C156625', domain: 'MI', name: 'Geboes Histologic Mucosal Score', specimenOrModality: 'Colonic Mucosal Biopsy' }
        ],
        eligibility: {
          inclusion: [
            'Age 18–75 years with UC diagnosed >=3 months prior to Screening.',
            'Modified Mayo Score 5–9 with centrally read Mayo Endoscopic Subscore >=2.',
            'Inadequate response or intolerance to >=1 conventional or advanced UC therapy.'
          ],
          exclusion: [
            'Crohn\'s disease, indeterminate colitis, fulminant colitis, or toxic megacolon.',
            'Active or latent tuberculosis (unless IGRA negative or prophylaxis initiated) or opportunistic infection.',
            'ALT or AST > 2.5x ULN or ALC < 0.8 x 10^9/L at Screening.'
          ]
        },
        ibIntelligence: {
          ibVersion: 'IB Edition 3.0 (BHZ-204 Oral Tablet)',
          mechanismAndPkSummary: 'Oral small-molecule selective TL1A/RIPK1 modulator; t1/2 ~14 hours supporting once-daily dosing without food effect; minimal renal clearance; moderate BCRP transporter substrate.',
          ipStorageAndPreparation: 'HDPE desiccant bottles stored at controlled room temperature (15°C to 25°C); dispense 1 bottle per 4-week study visit via IRT.',
          prohibitedConMedsFromDdi: [
            'Concurrent biologics (anti-TNF, vedolizumab, ustekinumab) — >=8 week or 5 half-life washout',
            'JAK inhibitors or S1P modulators — >=2 week washout',
            'Oral corticosteroids >20 mg/day prednisone equivalent'
          ],
          icfCoreRiskSummary: 'Potential risks for Master ICF: Upper respiratory infection, headache, transient transaminase (ALT/AST) elevation (~3.5%, reversible), lymphopenia, and theoretical infection/herpes zoster reactivation risk.',
          rsiExpectedSars: [
            { soc: 'Investigations', preferredTerm: 'Alanine aminotransferase (ALT) increased >3x ULN', expectedRate: '3.5%', managementRule: 'Repeat within 72h + Hy\'s Law workup; permanently discontinue if ALT >8x ULN or ALT >3x ULN + Bilirubin >2x ULN' },
            { soc: 'Infections & infestations', preferredTerm: 'Herpes zoster', expectedRate: '1.8%', managementRule: 'Interrupt BHZ-204 and initiate oral antiviral therapy until lesions crusted' }
          ]
        },
        operationalRequirements: {
          centralImaging: true,
          coldChainMinus80: false,
          unblindedPharmacist: false,
          specialtyBiopsyLab: true,
          ecoaProDevices: true,
          companionDiagnostic: true
        },
        amendmentDiff: {
          comparedVersions: 'Protocol v1.0 (Original)  vs.  Protocol v2.0 (Global Amendment 1)',
          summary: 'Amendment 1 expanded Screening from 21 to 35 days to accommodate IGRA TB testing + 5-day central endoscopy read turnaround, and added a Week 6 Fecal Calprotectin sample.',
          structuredDiffs: [
            { domain: 'Schedule of Activities', changeType: 'Modified', before: 'Screening Window: Day -21 to Day -1', after: 'Screening Window: Day -35 to Day -1' },
            { domain: 'Schedule of Activities', changeType: 'Added', before: 'Fecal Calprotectin at Scr, W0, W2, W12', after: 'Added Week 6 (Day 42 +/-3d) Fecal Calprotectin collection' }
          ],
          downstreamImpacts: [
            { targetSystem: 'EDC / eCRF Build', severity: 'high', actionRequired: 'Extend Screening visit window edit check on FRM_DM_IE to 35 days and enable FRM_LB_FCALP at Visit Week 6.' },
            { targetSystem: 'Central Lab / Pharmacy Manual', severity: 'medium', actionRequired: 'Add Week 6 stool collection kit to Central Lab kit resupply schedule.' },
            { targetSystem: 'Master ICF & IRB Re-Consent', severity: 'low', actionRequired: 'Update visit duration table in ICF (+1 stool kit at Week 6; no new invasive procedures).' }
          ]
        }
      },
      {
        id: 'sdr-crd-405',
        code: 'CRD-405',
        studyName: 'VALOR-HF',
        title: 'VALOR-HF: Phase III Randomized, Double-Blind, Placebo-Controlled Outcomes Study of Selective Cardiac Myosin Modulator VGC-405 in Chronic Heart Failure (HFrEF)',
        sponsor: 'Vanguard Cardiometabolics, Inc.',
        cro: 'Catalyst Cardiovascular CRO',
        phase: 'Phase III',
        therapeuticArea: 'Cardiovascular / Heart Failure',
        indication: 'Symptomatic Chronic Heart Failure with Reduced Ejection Fraction (HFrEF, LVEF <=40%)',
        interventionalModel: 'Parallel Event-Driven Outcomes Assignment',
        blinding: 'Double-Blind (Participant, Investigator, Sponsor & Independent CEC)',
        randomizationRatio: '1:1 Stratified',
        stratificationFactors: [
          'Baseline LVEF stratum (<=30% vs. >30% to <=40% by Echo Core Lab)',
          'Background SGLT2 inhibitor + ARNI therapy at randomization (Yes vs. No)',
          'Geographic Region (North America vs. UK/Western Europe)'
        ],
        sampleSizeN: 680,
        targetSites: 42,
        plannedCountries: ['United States', 'Canada', 'United Kingdom', 'Netherlands'],
        targetLpiDate: '2028-04-30',
        originMode: 'Published from Podium Protocol + Uploaded IB',
        activeProtocolVersion: 'Protocol v2.0 (Approved Final)',
        activeIbVersion: 'IB Edition 3.0',
        usdmStatus: 'Verified USDM v3.0 Baseline',
        sourceDocuments: [
          {
            id: 'sdoc-crd-1',
            docCategory: 'Protocol',
            versionLabel: 'Protocol v2.0 (Final Locked)',
            fileName: 'CRD-405_VALOR-HF_Protocol_v2.0_Approved.docx',
            sourceOrigin: 'Podium Protocol Auto-File',
            uploadedAt: '2026-10-25',
            active: true,
            notes: 'Event-driven Phase III HFrEF CV Death + Worsening HF outcomes design — 100% USDM v3.0 & SoA verified.'
          },
          {
            id: 'sdoc-crd-2',
            docCategory: "Investigator's Brochure (IB)",
            versionLabel: 'IB Edition 3.0 (Current RSI)',
            fileName: 'VGC-405_Investigators_Brochure_Ed3.0.pdf',
            sourceOrigin: 'Sponsor Regulatory Upload',
            uploadedAt: '2026-10-26',
            active: true,
            notes: 'Includes Phase IIa/IIb N=312 echocardiographic PK/PD modeling, Reference Safety Information (Section 7.2), and Echo-guided LVEF <30% dose down-titration rules.'
          }
        ],
        objectivesAndEstimands: [
          {
            id: 'oe-crd-1',
            level: 'Primary',
            objective: 'To demonstrate superiority of VGC-405 + GDMT vs. placebo + GDMT in reducing time to Cardiovascular Death or Worsening Heart Failure Event.',
            endpoint: 'Time to first CEC-adjudicated Cardiovascular Death, Heart Failure Hospitalization (HFH), or Urgent IV Diuretic HF Visit',
            estimandPopulation: 'Intent-to-Treat (ITT) randomized HFrEF cohort (N=680; 210 primary adjudicated events)',
            intercurrentEventStrategy: 'Treatment policy strategy regardless of study drug discontinuation or background GDMT adjustment; non-CV death treated as competing risk in sensitivity analysis',
            summaryMeasure: 'Stratified Hazard Ratio (HR) via Cox proportional hazards model (2-sided alpha = 0.05)'
          },
          {
            id: 'oe-crd-2',
            level: 'Secondary',
            objective: 'To evaluate patient-reported HF symptom & physical limitation improvement and myocardial remodeling.',
            endpoint: 'Change from baseline to Week 24 in KCCQ Total Symptom Score (KCCQ-TSS) and Core Lab Left Ventricular End-Systolic Volume Index (LVESVi)',
            estimandPopulation: 'Full Analysis Set (FAS)',
            intercurrentEventStrategy: 'Composite strategy assigning worst-rank score for intercurrent CV death prior to Week 24',
            summaryMeasure: 'Win-ratio / ANCOVA difference in least-squares means under hierarchical gatekeeping'
          }
        ],
        arms: [
          { name: 'Arm A: VGC-405 + Standard GDMT', type: 'Experimental', regimen: 'VGC-405 Oral Tablet starting at 25 mg BID, Echo- and PK-guided titration to 50 mg BID at Week 6 on top of stable GDMT' },
          { name: 'Arm B: Matching Placebo + Standard GDMT', type: 'Placebo Comparator', regimen: 'Matching Oral Placebo Tablet BID with sham IRT Echo/PK titration on top of stable GDMT' }
        ],
        epochs: ['Screening (Day -21 to -1)', '6-Week Echo/PK Guided Titration', 'Event-Driven Double-Blind Maintenance', 'End of Treatment', '30-Day Vital Status & Safety Follow-Up'],
        soa: {
          visits: [
            { id: 'c1', label: 'Screening', window: 'D-21 to -1' },
            { id: 'c2', label: 'Day 1 (Rand)', window: 'Day 1' },
            { id: 'c3', label: 'Week 2 PK/Echo', window: 'D14 +/-2d' },
            { id: 'c4', label: 'Week 6 Titration', window: 'D42 +/-3d' },
            { id: 'c5', label: 'Week 12', window: 'D84 +/-5d' },
            { id: 'c6', label: 'Week 24 & Q12W', window: 'Q84d +/-7d' },
            { id: 'c7', label: 'EOT / +30d', window: '+30d' }
          ],
          rows: [
            { proc: 'Informed Consent, NYHA Class & GDMT Review', sdtmDomain: 'DM / CE / CM', formOid: 'FRM_HF_BASE', cells: ['X', 'X', 'X', 'X', 'X', 'X', 'X'] },
            { proc: '2D/3D Transthoracic Echocardiogram (Core Lab)', sdtmDomain: 'CV / FA', formOid: 'FRM_ECHO_CORE', cells: ['X', '', 'X', 'X', '', 'X', 'X'] },
            { proc: 'Central NT-proBNP & High-Sensitivity Troponin T', sdtmDomain: 'LB', formOid: 'FRM_LB_CARDIO', cells: ['X', 'X', 'X', 'X', 'X', 'X', 'X'] },
            { proc: 'Trough VGC-405 Plasma PK (Blinded IRT Titration)', sdtmDomain: 'PC', formOid: 'FRM_PC_TROUGH', cells: ['', '', 'X', 'X', 'X', '', ''] },
            { proc: '12-Lead Digital ECG & Orthostatic BP', sdtmDomain: 'EG / VS', formOid: 'FRM_EG_VS', cells: ['X', 'X', 'X', 'X', 'X', 'X', 'X'] },
            { proc: 'KCCQ-23 & EQ-5D-5L Patient ePRO', sdtmDomain: 'QS', formOid: 'FRM_QS_KCCQ', cells: ['X', 'X', '', 'X', 'X', 'X', 'X'] },
            { proc: 'CEC Endpoint Dossier Packet (CV Death / HFH)', sdtmDomain: 'CE / DS', formOid: 'FRM_CEC_EVT', cells: ['', 'Cont', 'Cont', 'Cont', 'Cont', 'Cont', 'Cont'] }
          ]
        },
        biomedicalConcepts: [
          { code: 'C99524', domain: 'CV', name: 'Left Ventricular Ejection Fraction (Simpson Biplane LVEF)', specimenOrModality: '2D/3D Transthoracic Echo (Core Lab)' },
          { code: 'C82012', domain: 'LB', name: 'N-Terminal Pro-B-Type Natriuretic Peptide (NT-proBNP)', specimenOrModality: 'Central Serum / K2EDTA Plasma' },
          { code: 'C111329', domain: 'LB', name: 'High-Sensitivity Cardiac Troponin T (hs-cTnT)', specimenOrModality: 'Central Serum (Myocardial Strain Safety)' },
          { code: 'C121540', domain: 'QS', name: 'Kansas City Cardiomyopathy Questionnaire (KCCQ-TSS)', specimenOrModality: 'Validated Patient ePRO Tablet / BYOD' }
        ],
        eligibility: {
          inclusion: [
            'Age >= 18 years with chronic NYHA Class II–IV Heart Failure for >=3 months and LVEF <=40% confirmed by Central Echo Core Lab.',
            'Elevated NT-proBNP >=600 pg/mL (>=400 pg/mL if HF hospitalization within 12 months; >=1200 pg/mL if atrial fibrillation/flutter).',
            'Stable guideline-directed medical therapy (beta-blocker, ARNI/ACEi/ARB, MRA, and SGLT2i unless contraindicated) for >=4 weeks.'
          ],
          exclusion: [
            'Acute decompensated heart failure requiring IV inotropes/vasopressors or mechanical circulatory support within 14 days.',
            'ACS, stroke, PCI, CABG, or CRT implantation within 90 days prior to Screening.',
            'eGFR < 25 mL/min/1.73m2, symptomatic hypotension (SBP < 90 mmHg), or severe uncorrected primary valvular disease.'
          ]
        },
        ibIntelligence: {
          ibVersion: 'IB Edition 3.0 (VGC-405 Pooled Phase I/II N = 312)',
          mechanismAndPkSummary: 'Selective small-molecule allosteric cardiac myosin modulator prolonging systolic actin-myosin cross-bridge duty ratio without increasing intracellular calcium transients. Half-life ~19 hours; metabolized via CYP2C19 and CYP3A4.',
          ipStorageAndPreparation: 'Blinded film-coated tablets (25 mg, 50 mg, matching placebo) in wallet blister packs stored at 15°C–25°C; IRT assigns titration wallet automatically using blinded Week 2/Week 6 trough PK + Core Lab LVEF.',
          prohibitedConMedsFromDdi: [
            'Strong dual CYP2C19 / CYP3A4 inhibitors (fluconazole >200 mg/d, fluvoxamine) — increases VGC-405 Cmax ~1.9x',
            'Strong CYP3A4/2C19 inducers (rifampin, phenytoin, St. John\'s Wort)',
            'Concurrent investigational or commercial cardiac myosin activators/inhibitors (omecamtiv mecarbil, mavacamten)'
          ],
          icfCoreRiskSummary: 'Key Master ICF risks: Dizziness (7.4%), mild transient asymptomatic hs-Troponin T increase (3.2%, without ischemic ECG changes), atrial fibrillation (2.9%), and excessive systolic prolongation / transient LVEF dip if plasma trough >1000 ng/mL (monitored via Week 2 & Week 6 blood + Echo checks).',
          rsiExpectedSars: [
            { soc: 'Cardiac disorders', preferredTerm: 'Transient Asymptomatic hs-Troponin Elevation (>2x baseline)', expectedRate: '3.2%', managementRule: 'Repeat 12-lead ECG + hs-cTnT within 48h; hold or step down to 12.5 mg BID via IRT if ischemic symptoms or trough PK >800 ng/mL' },
            { soc: 'Cardiac disorders', preferredTerm: 'Atrial fibrillation / flutter new-onset', expectedRate: '2.9%', managementRule: 'Continue blinded study drug after rate/rhythm stabilization and anticoagulation assessment' },
            { soc: 'Vascular disorders', preferredTerm: 'Symptomatic hypotension', expectedRate: '4.1%', managementRule: 'Assess diuretic volume status first; temporary study drug interruption permitted for SBP <85 mmHg' }
          ]
        },
        operationalRequirements: {
          centralImaging: true,
          coldChainMinus80: false,
          unblindedPharmacist: false,
          specialtyBiopsyLab: false,
          ecoaProDevices: true,
          companionDiagnostic: false
        },
        amendmentDiff: {
          comparedVersions: 'Protocol v1.0 + IB Ed. 2.0  vs.  Protocol v2.0 + IB Ed. 3.0',
          summary: 'Protocol v2.0 added AF-adjusted NT-proBNP threshold (>=1200 pg/mL in atrial fibrillation) and integrated automated blinded Week 2/Week 6 PK + Echo IRT titration.',
          structuredDiffs: [
            { domain: 'Eligibility', changeType: 'Modified', before: 'Single NT-proBNP >=600 pg/mL cutoff for all rhythms', after: 'Stratified NT-proBNP cutoff: >=600 pg/mL sinus rhythm (>=400 if recent HFH) vs >=1200 pg/mL in AF/flutter' },
            { domain: 'Dosing & IRT Titration', changeType: 'Added', before: 'Investigator clinical titration at Week 6', after: 'Blinded IRT algorithmic titration integrating Week 2 trough PK (<750 ng/mL) + Echo Core Lab confirmation' }
          ],
          downstreamImpacts: [
            { targetSystem: 'EDC / eCRF Build', severity: 'high', actionRequired: 'Add baseline ECG rhythm conditional branch on FRM_HF_BASE NT-proBNP eligibility edit check.' },
            { targetSystem: 'IRT & Central PK Lab', severity: 'high', actionRequired: 'Enable automated HL7 trough PK feed from bioanalytical lab into IRT titration engine prior to Week 6 visit.' },
            { targetSystem: 'Podium Activate SSU Gates', severity: 'medium', actionRequired: 'Require Echo Core Lab phantom scan & sonographer certification before Site Greenlight.' }
          ]
        }
      }
    ];
  }

  return { getSampleSdrStudies };
})();
