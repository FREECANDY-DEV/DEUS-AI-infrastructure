
        if (new URLSearchParams(location.search).get('background') === '1') {
            document.documentElement.classList.add('import-background-mode');
        }
    





        // Database
        let dossiers = [];
        let profileStoreMode = false;
        let archiveProfileCount = 0;
        let profileWorkingSet = new Map();
        const PROFILE_STORE_THRESHOLD = 2500;
        const MIN_SEARCH_QUERY_LENGTH = 2;
        const PROFILE_WORKING_SET_MAX = 12000;
        let activeDossierId = null;
        let profileImageBase64 = '';
        let galleryImages = [];
        let customFields = [];
        let dossierLinks = [];
        let dossierVideos = [];
        let dossierFiles = [];
        let searchQuery = '';
        let currentSortMode = 'newest';
        let activeTypeFilter = 'all';
        let activeTagFilter = 'all';
        let activeCountryFilter = 'all';
        let gridPage = 1;
        let docsPageSize = 48;
        const filterSectionsOpen = { type: false, tags: false, country: false };
        let filtersBarOpen = false;
        const GRID_RENDER_CHUNK = 16;
        const META_BUILD_CHUNK = 2500;
        const FILTER_SCAN_CHUNK = 12000;
        const FILTER_SCAN_CHUNK_SEARCH = 48000;
        const FILTER_PARTIAL_RENDER_EVERY = 500;
        const LOAD_MIGRATE_CHUNK = 4000;
        const LOAD_FIRST_PAINT_MIN = 56;
        const LOAD_TAIL_PREVIEW_COUNT = 56;
        const SORT_KEY_CHUNK = 5000;
        const SEARCH_DEBOUNCE_MS = 320;
        let gridRenderGen = 0;
        let renderGridRaf = 0;
        let paginationUpdateRaf = 0;
        let searchDebounceTimer = null;
        let filteredCache = { key: '', indices: null, idList: null, usesProfileIds: false, searchQuery: '', filterSig: '' };
        let filterIndexCache = null;
        let metaBuildPromise = null;
        let filterIndexPromise = null;
        let searchScanGeneration = 0;
        let searchMetaWarmPromise = null;
        let sortedListCache = { sortKey: '', list: null, indices: null, promise: null };
        let archiveLoadState = { loading: false, loaded: 0, total: 0, previewMode: false };
        let archiveBackgroundSync = false;
        let archiveInstantBootDone = false;
        let archiveSyncProgress = { active: false, loaded: 0, total: 0, phase: 'idle' };
        let archiveSyncPromise = null;
        let archiveGridPainted = false;
        let compactBlueprintCache = {};
        let blueprintSvgIdCounter = 0;
        const SORT_ASYNC_THRESHOLD = 2000;

        const COUNTRY_LABELS = {
            US: 'United States', GB: 'United Kingdom', UK: 'United Kingdom', CA: 'Canada',
            AU: 'Australia', DE: 'Germany', FR: 'France', IT: 'Italy', ES: 'Spain',
            BR: 'Brazil', MX: 'Mexico', IN: 'India', JP: 'Japan', CN: 'China',
            RU: 'Russia', NL: 'Netherlands', SE: 'Sweden', NO: 'Norway', PL: 'Poland',
            TR: 'Turkey', EG: 'Egypt', SA: 'Saudi Arabia', AE: 'UAE', IL: 'Israel',
            PH: 'Philippines', ID: 'Indonesia', MY: 'Malaysia', SG: 'Singapore',
            NZ: 'New Zealand', IE: 'Ireland', PT: 'Portugal', GR: 'Greece', RO: 'Romania',
            UA: 'Ukraine', AR: 'Argentina', CL: 'Chile', CO: 'Colombia', ZA: 'South Africa'
        };

        const PERSONA_TYPES = [
            { id: 'all', label: 'All' },
            { id: 'person', label: 'Person' },
            { id: 'business', label: 'Business' },
            { id: 'ai', label: 'AI / Agent' },
            { id: 'organization', label: 'Organization' },
            { id: 'project', label: 'Project' }
        ];

        const TYPE_LABELS = { person: 'Person', business: 'Business', ai: 'AI', organization: 'Org', project: 'Project' };

        const PERSONA_SCHEMAS = {
            person: {
                section01: { heading: 'Classification & Identity', desc: 'Legal name, profession, operational codename, and discoverability tags.' },
                identity: {
                    name: { label: 'Full Legal Name', placeholder: 'e.g. John Michael Doe' },
                    occupation: { label: 'Occupation / Profession', placeholder: 'e.g. Journalist, Engineer, Physician' },
                    codename: { label: 'Codename / Handle', placeholder: 'e.g. The Shadow, Ghost' },
                    status: { label: 'Status', placeholder: 'e.g. Active, Retired, Missing, Deceased' }
                },
                origin: {
                    heading: 'Personal Background', desc: 'Birth details, citizenship, residence, and contact channels.',
                    file: 'background.sys',
                    fields: [
                        { docKey: 'aliases', inputId: 'formAliases', label: 'Known Aliases', placeholder: 'e.g. Johnny, Agent 47, maiden name' },
                        { docKey: 'dob', inputId: 'formDOB', label: 'Date of Birth', placeholder: 'e.g. 1984-08-15' },
                        { docKey: 'nationality', inputId: 'formNationality', label: 'Nationality / Citizenship', placeholder: 'e.g. American, Dual UK/US' },
                        { docKey: 'location', inputId: 'formLocation', label: 'Current Residence', placeholder: 'e.g. Brooklyn, New York, USA' },
                        { docKey: 'website', inputId: 'formWebsite', label: 'Personal Website', placeholder: 'e.g. https://johndoe.com' },
                        { docKey: 'contact', inputId: 'formContact', label: 'Phone / Email', placeholder: 'e.g. +1 555-0100 · john@email.com' }
                    ]
                },
                profile: {
                    heading: 'Physical Profile', desc: 'Observable physical characteristics used for identification.',
                    file: 'physical.dat', leftTitle: 'Physical Profile',
                    fields: [
                        { docKey: 'height', inputId: 'formHeight', label: 'Height', placeholder: 'e.g. 5\'11" / 180 cm' },
                        { docKey: 'weight', inputId: 'formWeight', label: 'Weight', placeholder: 'e.g. 175 lbs / 79 kg' },
                        { docKey: 'eyeColor', inputId: 'formEyes', label: 'Eye Color', placeholder: 'e.g. Brown, Hazel, Blue' },
                        { docKey: 'hairColor', inputId: 'formHair', label: 'Hair Color', placeholder: 'e.g. Black, Blonde, Graying' }
                    ]
                },
                capabilities: {
                    heading: 'Capabilities & Intelligence', desc: 'Skills, affiliations, personal goals, and analyst notes.',
                    capabilities: { label: 'Skills & Expertise', placeholder: 'Languages, certifications, specialties, known abilities...' },
                    affiliations: { label: 'Affiliations & Memberships', placeholder: 'Employers, clubs, fraternities, organizations...' },
                    techStack: { label: 'Tools & Equipment', placeholder: 'Software, gear, methods routinely used...' },
                    mission: { label: 'Personal Goals', placeholder: 'Stated ambitions, motivations, objectives...' },
                    intelligence: { label: 'Analyst Notes', placeholder: 'Behavioral observations, background check findings...' },
                    capabilitiesFile: 'skills.log', missionFile: 'goals.log', intelligenceFile: 'analyst.notes', infraFile: 'affiliations.sys',
                    infraHeading: 'Affiliations & Tools'
                },
                media: { heading: 'Media & Biography', desc: 'Portrait photo, life story, and reference gallery.', bioLabel: 'Biography', bioPlaceholder: 'Education, career history, family, notable life events...' }
            },
            business: {
                section01: { heading: 'Business Identity', desc: 'Registered name, industry, brand codename, and classification tags.' },
                identity: {
                    name: { label: 'Company / Brand Name', placeholder: 'e.g. Acme Corporation' },
                    occupation: { label: 'Industry / Sector', placeholder: 'e.g. FinTech, Retail, SaaS, Manufacturing' },
                    codename: { label: 'Brand / Trade Name', placeholder: 'e.g. Acme Cloud, The Acme Group' },
                    status: { label: 'Operating Status', placeholder: 'e.g. Active, Stealth, Acquired, Dissolved' }
                },
                origin: {
                    heading: 'Corporate Registration', desc: 'Incorporation details, headquarters, and public contact points.',
                    file: 'registration.sys',
                    fields: [
                        { docKey: 'aliases', inputId: 'formAliases', label: 'Trade Names / DBA', placeholder: 'e.g. Acme Labs, Acme Inc.' },
                        { docKey: 'dob', inputId: 'formDOB', label: 'Founded / Incorporated', placeholder: 'e.g. 2019-03-15 or March 2019' },
                        { docKey: 'nationality', inputId: 'formNationality', label: 'Country of Incorporation', placeholder: 'e.g. United States, Delaware C-Corp' },
                        { docKey: 'location', inputId: 'formLocation', label: 'Headquarters', placeholder: 'e.g. San Francisco, CA · Remote-first' },
                        { docKey: 'website', inputId: 'formWebsite', label: 'Company Website', placeholder: 'e.g. https://acme.com' },
                        { docKey: 'contact', inputId: 'formContact', label: 'Business Contact', placeholder: 'e.g. hello@acme.com · +1 800-555-0100' }
                    ]
                },
                profile: {
                    heading: 'Business Profile', desc: 'Scale, financials, and legal structure.',
                    file: 'company.dat', leftTitle: 'Business Profile',
                    fields: [
                        { docKey: 'height', inputId: 'formHeight', label: 'Industry Focus', placeholder: 'e.g. B2B SaaS, E-commerce, Healthcare' },
                        { docKey: 'weight', inputId: 'formWeight', label: 'Employee Count', placeholder: 'e.g. 11–50, ~200 employees' },
                        { docKey: 'eyeColor', inputId: 'formEyes', label: 'Annual Revenue', placeholder: 'e.g. $2M ARR, $50M revenue (2024)' },
                        { docKey: 'hairColor', inputId: 'formHair', label: 'Legal Structure', placeholder: 'e.g. LLC, C-Corp, Sole Proprietorship' }
                    ]
                },
                capabilities: {
                    heading: 'Operations & Market', desc: 'Products, partnerships, objectives, and competitive intelligence.',
                    capabilities: { label: 'Products & Services', placeholder: 'Core offerings, product lines, service catalog...' },
                    affiliations: { label: 'Partners & Investors', placeholder: 'VC backers, strategic partners, key clients...' },
                    techStack: { label: 'Technology Stack', placeholder: 'e.g. AWS, React, PostgreSQL, Stripe...' },
                    mission: { label: 'Business Objectives', placeholder: 'Mission statement, quarterly goals, growth targets...' },
                    intelligence: { label: 'Market Intelligence', placeholder: 'Competitors, market position, SWOT notes...' },
                    capabilitiesFile: 'products.log', missionFile: 'objectives.log', intelligenceFile: 'market.intel', infraFile: 'partners.sys',
                    infraHeading: 'Partners & Infrastructure'
                },
                media: { heading: 'Media & Company Profile', desc: 'Logo or photo, company narrative, and reference images.', bioLabel: 'Company Overview', bioPlaceholder: 'Company history, founding story, milestones, culture...' }
            },
            ai: {
                section01: { heading: 'Agent Identity', desc: 'System name, primary function, internal codename, and classification tags.' },
                identity: {
                    name: { label: 'Agent / System Name', placeholder: 'e.g. DEUS, GPT Assistant, CodeBot' },
                    occupation: { label: 'Primary Function', placeholder: 'e.g. Chat Assistant, Code Agent, Research Bot' },
                    codename: { label: 'Internal Codename', placeholder: 'e.g. Project Athena, Model X' },
                    status: { label: 'Deployment Status', placeholder: 'e.g. Production, Beta, Deprecated, Offline' }
                },
                origin: {
                    heading: 'System Origin', desc: 'Developer, deployment environment, and access endpoints.',
                    file: 'origin.sys',
                    fields: [
                        { docKey: 'aliases', inputId: 'formAliases', label: 'Alternate Names / Versions', placeholder: 'e.g. Deus v2, The Watcher, Liquid Eye' },
                        { docKey: 'dob', inputId: 'formDOB', label: 'Release / Deploy Date', placeholder: 'e.g. 2024-06-01 · v1.0 launch' },
                        { docKey: 'nationality', inputId: 'formNationality', label: 'Developer / Provider', placeholder: 'e.g. OpenAI, Anthropic, In-house team' },
                        { docKey: 'location', inputId: 'formLocation', label: 'Deployment Region', placeholder: 'e.g. Browser local · US-East cloud · On-premise' },
                        { docKey: 'website', inputId: 'formWebsite', label: 'Documentation URL', placeholder: 'e.g. https://docs.example.com/agent' },
                        { docKey: 'contact', inputId: 'formContact', label: 'API / Access Endpoint', placeholder: 'e.g. /v1/chat · localhost:11434 · API key required' }
                    ]
                },
                profile: {
                    heading: 'Model Specifications', desc: 'Architecture, capacity, modalities, and runtime environment.',
                    file: 'model.spec', leftTitle: 'Model Specs',
                    fields: [
                        { docKey: 'height', inputId: 'formHeight', label: 'Model / Version', placeholder: 'e.g. GPT-4o, Claude 3.5, Llama 3 70B' },
                        { docKey: 'weight', inputId: 'formWeight', label: 'Context Window', placeholder: 'e.g. 128K tokens, 200K tokens' },
                        { docKey: 'eyeColor', inputId: 'formEyes', label: 'Modalities', placeholder: 'e.g. Text, Vision, Audio (TTS/STT)' },
                        { docKey: 'hairColor', inputId: 'formHair', label: 'Runtime Environment', placeholder: 'e.g. Browser · Node.js · Cloud API · Edge' }
                    ]
                },
                capabilities: {
                    heading: 'Capabilities & Behavior', desc: 'Functions, integrations, purpose, and behavioral notes.',
                    capabilities: { label: 'Functions & Tools', placeholder: 'Tool use, plugins, MCP servers, allowed actions...' },
                    affiliations: { label: 'Integrations', placeholder: 'Connected apps, APIs, data sources, MCP tools...' },
                    techStack: { label: 'Underlying Stack', placeholder: 'e.g. Canvas, Web Audio, localStorage, marked.js...' },
                    mission: { label: 'System Purpose', placeholder: 'Designed objectives, user-facing goals, scope limits...' },
                    intelligence: { label: 'Behavior Notes', placeholder: 'Persona traits, safety rules, known limitations...' },
                    capabilitiesFile: 'functions.log', missionFile: 'purpose.log', intelligenceFile: 'behavior.notes', infraFile: 'integrations.sys',
                    infraHeading: 'Integrations & Stack'
                },
                media: { heading: 'Media & System Docs', desc: 'Avatar or screenshot, system documentation, and reference gallery.', bioLabel: 'System Overview', bioPlaceholder: 'Architecture description, feature set, deployment notes...' }
            },
            organization: {
                section01: { heading: 'Organization Identity', desc: 'Official name, focus area, shorthand, and classification tags.' },
                identity: {
                    name: { label: 'Organization Name', placeholder: 'e.g. Mozilla Foundation, IEEE, Red Cross' },
                    occupation: { label: 'Focus Area / Mission Type', placeholder: 'e.g. Non-profit, Professional body, Research institute' },
                    codename: { label: 'Short Name / Acronym', placeholder: 'e.g. WHO, EFF, ACM' },
                    status: { label: 'Operational Status', placeholder: 'e.g. Active, Inactive, Under review' }
                },
                origin: {
                    heading: 'Establishment & Reach', desc: 'Founding, jurisdiction, offices, and public contact.',
                    file: 'establishment.sys',
                    fields: [
                        { docKey: 'aliases', inputId: 'formAliases', label: 'Former Names', placeholder: 'e.g. Previous titles, merged entities' },
                        { docKey: 'dob', inputId: 'formDOB', label: 'Established', placeholder: 'e.g. 1884 · Founded 2010' },
                        { docKey: 'nationality', inputId: 'formNationality', label: 'Jurisdiction / Origin', placeholder: 'e.g. International, Swiss, US federally registered' },
                        { docKey: 'location', inputId: 'formLocation', label: 'Primary Office / HQ', placeholder: 'e.g. Geneva, Switzerland · Global chapters' },
                        { docKey: 'website', inputId: 'formWebsite', label: 'Official Website', placeholder: 'e.g. https://organization.org' },
                        { docKey: 'contact', inputId: 'formContact', label: 'Public Contact', placeholder: 'e.g. press@org.org · +41 22 555 0100' }
                    ]
                },
                profile: {
                    heading: 'Organizational Profile', desc: 'Structure, membership, scope, and leadership.',
                    file: 'org.dat', leftTitle: 'Org Profile',
                    fields: [
                        { docKey: 'height', inputId: 'formHeight', label: 'Organization Type', placeholder: 'e.g. NGO, Trade union, Government agency' },
                        { docKey: 'weight', inputId: 'formWeight', label: 'Member Count', placeholder: 'e.g. ~50,000 members, 12 chapters' },
                        { docKey: 'eyeColor', inputId: 'formEyes', label: 'Geographic Scope', placeholder: 'e.g. Global, North America, Regional' },
                        { docKey: 'hairColor', inputId: 'formHair', label: 'Leadership', placeholder: 'e.g. Dr. Jane Smith, Executive Director' }
                    ]
                },
                capabilities: {
                    heading: 'Programs & Operations', desc: 'Initiatives, alliances, mission, and internal notes.',
                    capabilities: { label: 'Programs & Initiatives', placeholder: 'Key programs, campaigns, services offered...' },
                    affiliations: { label: 'Allied Organizations', placeholder: 'Partner NGOs, member bodies, coalitions...' },
                    techStack: { label: 'Infrastructure', placeholder: 'Platforms, internal systems, communication tools...' },
                    mission: { label: 'Mission Statement', placeholder: 'Official mission, charter objectives...' },
                    intelligence: { label: 'Internal Notes', placeholder: 'Governance notes, funding sources, analyst remarks...' },
                    capabilitiesFile: 'programs.log', missionFile: 'mission.log', intelligenceFile: 'internal.notes', infraFile: 'alliances.sys',
                    infraHeading: 'Alliances & Infrastructure'
                },
                media: { heading: 'Media & History', desc: 'Logo, organizational history, and reference gallery.', bioLabel: 'Organization History', bioPlaceholder: 'Founding story, major milestones, governance structure...' }
            },
            project: {
                section01: { heading: 'Project Identity', desc: 'Project name, category, internal codename, and classification tags.' },
                identity: {
                    name: { label: 'Project / Product Name', placeholder: 'e.g. Apollo CMS, Project Nightingale' },
                    occupation: { label: 'Project Type', placeholder: 'e.g. Web app, Open-source library, Research, Hardware' },
                    codename: { label: 'Internal Codename', placeholder: 'e.g. Project Alpha, codename NIGHT' },
                    status: { label: 'Project Status', placeholder: 'e.g. In Development, Beta, Launched, Archived' }
                },
                origin: {
                    heading: 'Project Origin', desc: 'Start date, maintainer, hub location, and contact.',
                    file: 'project.sys',
                    fields: [
                        { docKey: 'aliases', inputId: 'formAliases', label: 'Alternate Titles', placeholder: 'e.g. Working titles, fork names' },
                        { docKey: 'dob', inputId: 'formDOB', label: 'Start Date', placeholder: 'e.g. 2025-01-15 · Q1 2025 kickoff' },
                        { docKey: 'nationality', inputId: 'formNationality', label: 'Maintained By', placeholder: 'e.g. Acme Corp, Open-source community, Solo dev' },
                        { docKey: 'location', inputId: 'formLocation', label: 'Primary Hub', placeholder: 'e.g. GitHub org, internal monorepo, lab' },
                        { docKey: 'website', inputId: 'formWebsite', label: 'Repository / URL', placeholder: 'e.g. https://github.com/org/project' },
                        { docKey: 'contact', inputId: 'formContact', label: 'Maintainer Contact', placeholder: 'e.g. dev@project.io · Discord #project' }
                    ]
                },
                profile: {
                    heading: 'Project Specs', desc: 'Version, phase, platform, and target audience.',
                    file: 'specs.dat', leftTitle: 'Project Specs',
                    fields: [
                        { docKey: 'height', inputId: 'formHeight', label: 'Current Version', placeholder: 'e.g. v2.4.1, 0.9-beta' },
                        { docKey: 'weight', inputId: 'formWeight', label: 'Development Phase', placeholder: 'e.g. Alpha, Beta, Production, Maintenance' },
                        { docKey: 'eyeColor', inputId: 'formEyes', label: 'Target Platform', placeholder: 'e.g. Web, iOS/Android, Cross-platform' },
                        { docKey: 'hairColor', inputId: 'formHair', label: 'Target Audience', placeholder: 'e.g. Developers, Enterprise teams, Consumers' }
                    ]
                },
                capabilities: {
                    heading: 'Scope & Development', desc: 'Features, dependencies, objectives, and dev notes.',
                    capabilities: { label: 'Features & Scope', placeholder: 'Core features, planned modules, deliverables...' },
                    affiliations: { label: 'Dependencies & Stakeholders', placeholder: 'Upstream libs, sponsors, dependent teams...' },
                    techStack: { label: 'Tech Stack', placeholder: 'e.g. TypeScript, React, PostgreSQL, Docker...' },
                    mission: { label: 'Project Objectives', placeholder: 'Success criteria, roadmap goals, KPIs...' },
                    intelligence: { label: 'Development Notes', placeholder: 'Architecture decisions, blockers, technical debt...' },
                    capabilitiesFile: 'features.log', missionFile: 'objectives.log', intelligenceFile: 'dev.notes', infraFile: 'deps.sys',
                    infraHeading: 'Dependencies & Stack'
                },
                media: { heading: 'Media & Documentation', desc: 'Screenshots, project overview, and reference gallery.', bioLabel: 'Project Overview', bioPlaceholder: 'Project summary, architecture, roadmap, changelog highlights...' }
            }
        };

        const getPersonaSchema = (type) => PERSONA_SCHEMAS[type] || PERSONA_SCHEMAS.person;

        const setFormFieldMeta = (inputId, meta = {}) => {
            const input = document.getElementById(inputId);
            if (!input) return;
            if (meta.placeholder !== undefined) input.placeholder = meta.placeholder;
            const group = input.closest('.form-group');
            if (!group) return;
            const label = group.querySelector('label');
            if (label && meta.label) label.textContent = meta.label;
            const hint = group.querySelector('.field-hint');
            if (hint) {
                if (meta.hint) {
                    hint.textContent = meta.hint;
                    hint.style.display = '';
                } else if (meta.hideHint) {
                    hint.style.display = 'none';
                }
            }
        };

        const setPanelMeta = (sectionNum, heading, desc) => {
            const panel = document.querySelector(`.form-panel[data-form-section="${sectionNum}"]`);
            if (!panel) return;
            const h = panel.querySelector('.form-panel-heading');
            const d = panel.querySelector('.form-panel-desc');
            if (h && heading) h.textContent = heading;
            if (d && desc) d.textContent = desc;
        };

        const applyPersonaSchema = (type) => {
            const schema = getPersonaSchema(type);
            setPanelMeta('01', schema.section01.heading, schema.section01.desc);
            setFormFieldMeta('formName', schema.identity.name);
            setFormFieldMeta('formOccupation', schema.identity.occupation);
            setFormFieldMeta('formCodename', schema.identity.codename);
            setFormFieldMeta('formStatus', schema.identity.status);

            setPanelMeta('02', schema.origin.heading, schema.origin.desc);
            schema.origin.fields.forEach(f => setFormFieldMeta(f.inputId, f));

            setPanelMeta('03', schema.profile.heading, schema.profile.desc);
            schema.profile.fields.forEach(f => setFormFieldMeta(f.inputId, f));

            setPanelMeta('04', schema.capabilities.heading, schema.capabilities.desc);
            setFormFieldMeta('formCapabilities', schema.capabilities.capabilities);
            setFormFieldMeta('formAffiliations', schema.capabilities.affiliations);
            setFormFieldMeta('formTechStack', schema.capabilities.techStack);
            setFormFieldMeta('formMission', schema.capabilities.mission);
            setFormFieldMeta('formIntelligence', schema.capabilities.intelligence);

            setFormFieldMeta('formBio', {
                label: schema.media.bioLabel,
                placeholder: schema.media.bioPlaceholder
            });
            setPanelMeta('05', schema.media.heading, schema.media.desc);
        };

        const getDocValue = (doc, docKey) => {
            if (docKey === 'eyeColor') return doc.eyeColor;
            if (docKey === 'hairColor') return doc.hairColor;
            return doc[docKey];
        };

        const getOriginDetailItems = (doc, schema) => {
            const typeLabel = TYPE_LABELS[doc.type] || 'Person';
            const items = [
                { label: 'type', value: typeLabel },
                { label: schema.identity.codename.label, value: doc.codename },
                ...schema.origin.fields.map(f => ({ label: f.label, value: getDocValue(doc, f.docKey) }))
            ];
            if (doc.type === 'person') {
                const gender = getPersonGender(doc);
                const age = getPersonAge(doc);
                const dobIdx = items.findIndex(i => /birth/i.test(i.label));
                const insertAt = dobIdx >= 0 ? dobIdx + 1 : items.length;
                const extras = [];
                if (gender) extras.push({ label: 'Gender', value: gender });
                if (age != null) extras.push({ label: 'Age', value: `${age} years` });
                if (extras.length) items.splice(insertAt, 0, ...extras);
            }
            return items;
        };

        const getProfileDetailItems = (doc, schema) =>
            schema.profile.fields.map(f => ({ label: f.label, value: getDocValue(doc, f.docKey) }));

        const DEUS_PERSONA_ID = 'd_deus';

        const stripDeusPersonaFromMemory = () => {
            if (!dossiers.some(d => d.id === DEUS_PERSONA_ID)) return false;
            dossiers = dossiers.filter(d => d.id !== DEUS_PERSONA_ID);
            if (!profileStoreMode) archiveProfileCount = dossiers.length;
            return true;
        };

        const removeDeusPersonaFromArchive = async () => {
            stripDeusPersonaFromMemory();
            if (typeof DeusProfileStore === 'undefined') return;
            try {
                const existing = await DeusProfileStore.get(DEUS_PERSONA_ID);
                if (!existing) return;
                await DeusProfileStore.remove(DEUS_PERSONA_ID);
                archiveProfileCount = await DeusProfileStore.countRecords();
                invalidateArchiveSourceStatsCache();
            } catch (e) {
                console.warn('Could not remove DEUS persona from archive', e);
            }
        };

        const parseTags = (val) => {
            if (Array.isArray(val)) return val.map(t => String(t).trim()).filter(Boolean);
            if (!val) return [];
            return String(val).split(',').map(t => t.trim()).filter(Boolean);
        };

        const escapeHtml = (str) => {
            if (!str) return '';
            return String(str)
                .replace(/&/g, '&amp;')
                .replace(/</g, '&lt;')
                .replace(/>/g, '&gt;')
                .replace(/"/g, '&quot;');
        };

        const migrateDossier = (d) => {
            if (!d.type) d.type = 'person';
            d.tags = parseTags(d.tags);
            if (!d.createdAt) {
                const parts = String(d.id || '').split('_');
                d.createdAt = parts.length > 1 ? parseInt(parts[1], 10) || Date.now() : Date.now();
            }
            ['codename','status','website','contact','capabilities','affiliations','techStack','mission','intelligence'].forEach(k => {
                if (d[k] === undefined) d[k] = '';
            });
            if (!Array.isArray(d.customFields)) d.customFields = [];
            if (!Array.isArray(d.links)) d.links = [];
            if (!Array.isArray(d.videos)) d.videos = [];
            if (!Array.isArray(d.files)) d.files = [];
            if (!Array.isArray(d.gallery)) d.gallery = [];
            if (!d.matchKeys || typeof d.matchKeys !== 'object') {
                d.matchKeys = { emails: [], phones: [], usernames: [], fbIds: [] };
            } else {
                d.matchKeys.emails = d.matchKeys.emails || [];
                d.matchKeys.phones = d.matchKeys.phones || [];
                d.matchKeys.usernames = d.matchKeys.usernames || [];
                d.matchKeys.fbIds = d.matchKeys.fbIds || [];
            }
            if (d._meta) {
                delete d._meta.searchBlob;
                delete d._meta.searchDigitBlob;
            }
            if (d.dbSource && typeof d.dbSource === 'object') {
                if (d.dbSource.row) d.dbSource.row = compactDbRow(d.dbSource.row);
            } else {
                d.dbSource = null;
            }
            return d;
        };

        const isValidPersonName = (val) => {
            const v = String(val || '').trim();
            if (!v || v.length > 120) return false;
            if (/^\d+$/.test(v)) return false;
            if (/^0x[0-9a-f]+$/i.test(v)) return false;
            if (/facebook\.com|fb\.com|fb\.me|https?:\/\//i.test(v)) return false;
            if (/^\d[\d\s\-+().]{7,}$/.test(v) && !/[a-zA-Z\u0590-\u05FF]{2,}/.test(v)) return false;
            const dashParts = v.split(/\s*-\s*/).map(p => p.trim()).filter(Boolean);
            if (dashParts.length >= 2 && dashParts.some(p => /facebook\.com|fb\.com/i.test(p))) return false;
            return /[a-zA-Z\u0590-\u05FF]/.test(v);
        };

        const normalizeProfileUrl = (val) => {
            let u = String(val || '').trim();
            if (!u) return '';
            if (!/^https?:\/\//i.test(u)) u = 'https://' + u.replace(/^\/\//, '');
            return u;
        };

        const extractFacebookUrl = (val) => {
            const s = String(val || '').trim();
            if (!/facebook\.com|fb\.com|fb\.me/i.test(s)) return '';
            const m = s.match(/(?:https?:\/\/)?(?:www\.)?(?:facebook|fb)\.com[^\s"'<>]*/i);
            return m ? normalizeProfileUrl(m[0]) : normalizeProfileUrl(s);
        };

        const SOCIAL_OR_WEB_HOST_RE = /(?:facebook|fb|instagram|twitter|x|linkedin|youtube|youtu|tiktok|github|discord|t\.me|telegram|reddit|twitch|snapchat|pinterest|whatsapp|vk\.com|ok\.ru)\./i;

        const extractWebUrl = (val) => {
            const s = String(val || '').trim();
            if (!s) return '';
            const fb = extractFacebookUrl(s);
            if (fb) return fb;
            const http = s.match(/https?:\/\/[^\s"'<>)\]]+/i);
            if (http) return normalizeProfileUrl(http[0]);
            if (SOCIAL_OR_WEB_HOST_RE.test(s) || /^www\./i.test(s)) return normalizeProfileUrl(s);
            const domain = s.match(/(?:www\.)?[a-z0-9][-a-z0-9]*(?:\.[a-z]{2,})+(?:\/[^\s"'<>]*)?/i);
            if (domain && (SOCIAL_OR_WEB_HOST_RE.test(domain[0]) || /^www\./i.test(domain[0]))) {
                return normalizeProfileUrl(domain[0]);
            }
            return '';
        };

        /** Email form: local@domain.tld — any top-level domain (com, io, co.uk, etc.). */
        const EMAIL_VALUE_WHOLE_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/i;
        const EMAIL_EXTRACT_RE = /[^\s@]+@[^\s@]+\.[^\s@]+/gi;
        const EMAIL_EXTRACT_PATTERN = '[^\\s@]+@[^\\s@]+\\.[^\\s@]+';

        const isEmailFormValue = (val) => {
            const s = String(val || '').trim();
            return s.length > 0 && EMAIL_VALUE_WHOLE_RE.test(s);
        };

        const extractEmailFromValue = (val) => {
            const s = String(val || '').trim();
            if (!s) return '';
            if (isEmailFormValue(s)) return s.toLowerCase();
            const m = s.match(EMAIL_EXTRACT_RE);
            return m?.[0] ? m[0].toLowerCase() : '';
        };

        const linkLabelForUrl = (url) => {
            const u = String(url || '').toLowerCase();
            if (/facebook\.com|fb\.com/.test(u)) return 'Facebook';
            if (/instagram\.com/.test(u)) return 'Instagram';
            if (/twitter\.com|x\.com/.test(u)) return 'X / Twitter';
            if (/linkedin\.com/.test(u)) return 'LinkedIn';
            if (/youtube\.com|youtu\.be/.test(u)) return 'YouTube';
            if (/github\.com/.test(u)) return 'GitHub';
            if (/tiktok\.com/.test(u)) return 'TikTok';
            if (/discord/.test(u)) return 'Discord';
            if (/t\.me|telegram/.test(u)) return 'Telegram';
            if (/reddit\.com/.test(u)) return 'Reddit';
            if (/twitch\.tv/.test(u)) return 'Twitch';
            return 'Link';
        };

        const applyWebsiteOrSocialLinkToPersona = (persona, val) => {
            const url = extractWebUrl(val);
            if (!url) return;
            persona.website = persona.website || url;
            addLinkIfNew(persona, url, linkLabelForUrl(url));
            if (/facebook\.com|fb\.com/i.test(url)) {
                const fbId = extractFacebookIdFromUrl(url);
                if (fbId) {
                    persona.matchKeys.fbIds = persona.matchKeys.fbIds || [];
                    if (!persona.matchKeys.fbIds.includes(fbId)) persona.matchKeys.fbIds.push(fbId);
                    if (!findCustomFieldValue(persona, /facebook id/i)) pushCustomField(persona, 'Facebook ID', fbId);
                }
            }
        };

        const applyFacebookUrlToPersona = (persona, url) => applyWebsiteOrSocialLinkToPersona(persona, url);

        const buildFacebookProfileUrl = (fbId) => {
            const id = String(fbId || '').replace(/\D/g, '');
            if (!id || id.length < 5) return '';
            return `https://www.facebook.com/profile.php?id=${id}`;
        };

        const extractFacebookIdFromUrl = (url) => {
            const u = String(url || '');
            const q = u.match(/[?&]id=(\d+)/i);
            if (q) return q[1];
            const path = u.match(/facebook\.com\/(?:profile\.php\/)?(?:id=)?(\d{5,})/i);
            if (path) return path[1];
            const tail = u.match(/facebook\.com\/(\d{5,})(?:[/?#]|$)/i);
            return tail ? tail[1] : '';
        };

        const parseCompositeIdentityLine = (text) => {
            const s = String(text || '').trim();
            if (!s) return null;

            const fbUrl = extractFacebookUrl(s);
            const dashParts = s.split(/\s*-\s*/).map(p => p.trim()).filter(Boolean);

            let m = s.match(/^(\+?\d[\d\s\-()]{7,14})\s*-\s*(https?:\/\/[^\s-]+)\s*-\s*(.+)$/i);
            if (m && /facebook/i.test(m[2])) {
                return { phone: m[1].replace(/\D/g, '').length >= 9 ? m[1].trim() : '', facebookUrl: extractFacebookUrl(m[2]), name: m[3].trim() };
            }

            m = s.match(/^(https?:\/\/[^\s-]+facebook[^\s-]+)\s*-\s*(.+)$/i);
            if (m) return { facebookUrl: extractFacebookUrl(m[1]), name: m[2].trim() };

            if (dashParts.length >= 3 && dashParts.some(p => /facebook/i.test(p))) {
                const urlPart = dashParts.find(p => /facebook/i.test(p)) || '';
                const phonePart = dashParts.find(p => /^\d{9,13}$/.test(p.replace(/\D/g, ''))) || '';
                const namePart = [...dashParts].reverse().find(p => isValidPersonName(p));
                return {
                    phone: phonePart,
                    facebookUrl: extractFacebookUrl(urlPart),
                    name: namePart || ''
                };
            }

            if (fbUrl) {
                let name = s.replace(fbUrl, ' ').replace(/https?:\/\//gi, ' ');
                name = name.replace(/\b\d{9,13}\b/g, ' ').replace(/\s*-\s*/g, ' ').replace(/\s+/g, ' ').trim();
                const namePart = dashParts.find(p => isValidPersonName(p));
                return { facebookUrl: fbUrl, name: namePart || (isValidPersonName(name) ? name : ''), phone: (s.match(/\b(\d{9,13})\b/) || [])[1] || '' };
            }
            return null;
        };

        const professionalizeMappedPersona = (persona, rawRecord) => {
            if (!persona) return persona;
            const sources = [];
            if (rawRecord?._rawLine) sources.push(String(rawRecord._rawLine));
            else if (rawRecord && typeof rawRecord === 'object') {
                Object.values(rawRecord).forEach(v => { if (v != null && v !== '') sources.push(String(v)); });
            }
            [persona.name, persona.contact, persona.website, persona.bio].forEach(v => { if (v) sources.push(String(v)); });
            (persona.customFields || []).forEach(f => { if (f?.value) sources.push(String(f.value)); });

            let parsedName = '';
            let parsedPhone = '';
            let parsedUrl = '';

            for (const src of sources) {
                const parsed = parseCompositeIdentityLine(src);
                if (!parsed) continue;
                if (parsed.name && !parsedName) parsedName = parsed.name;
                if (parsed.phone && !parsedPhone) parsedPhone = parsed.phone;
                if (parsed.facebookUrl && !parsedUrl) parsedUrl = parsed.facebookUrl;
            }

            if (parsedUrl) applyFacebookUrlToPersona(persona, parsedUrl);
            if (parsedPhone) {
                persona.matchKeys.phones = persona.matchKeys.phones || [];
                const norm = parsedPhone.replace(/\D/g, '');
                if (norm.length >= 9 && !persona.matchKeys.phones.some(p => p.replace(/\D/g, '') === norm)) {
                    persona.matchKeys.phones.push(parsedPhone);
                }
                if (!persona.contact?.includes(parsedPhone)) {
                    persona.contact = persona.contact ? `${persona.contact} · ${parsedPhone}` : parsedPhone;
                }
            }
            if (parsedName && (!persona.name || !isValidPersonName(persona.name))) {
                persona.name = parsedName;
            } else if (persona.name && !isValidPersonName(persona.name)) {
                const fix = parseCompositeIdentityLine(persona.name);
                if (fix?.name) persona.name = fix.name;
            }

            persona.customFields = (persona.customFields || []).filter(f => {
                const title = String(f.title || '');
                const val = String(f.value || '').trim();
                if (!val) return false;
                if (/facebook profile url|profile url|social link|website url|website/i.test(title) && extractWebUrl(val)) {
                    applyWebsiteOrSocialLinkToPersona(persona, val);
                    return false;
                }
                if (val === persona.name) return false;
                const embedded = parseCompositeIdentityLine(val);
                if (embedded && (embedded.facebookUrl || embedded.name) && val.includes(' - ')) {
                    if (embedded.facebookUrl) applyFacebookUrlToPersona(persona, embedded.facebookUrl);
                    if (embedded.name && !persona.name) persona.name = embedded.name;
                    return false;
                }
                return true;
            });

            if (persona.name && !isValidPersonName(persona.name)) {
                const fix = parseCompositeIdentityLine(persona.name);
                persona.name = fix?.name || getRecordDisplayName({ customFields: persona.customFields, matchKeys: persona.matchKeys }) || '';
            }
            return persona;
        };

        const buildDelimitedRawLineSchema = (sampleLine) => {
            const line = String(sampleLine || '').trim();
            if (!line) return null;

            const parsed = parseCompositeIdentityLine(line);
            if (parsed?.facebookUrl && parsed?.name) {
                const parts = line.split(/\s*-\s*/).map(p => p.trim()).filter(Boolean);
                const urlIdx = parts.findIndex(p => /facebook/i.test(p));
                const phoneIdx = parts.findIndex(p => /^\d{9,13}$/.test(p.replace(/\D/g, '')));
                const nameIdx = parts.length - 1;
                return {
                    recordStructure: 'delimited_row',
                    recordDescription: 'Facebook export line: phone/ID · profile URL · person name',
                    fields: [
                        ...(phoneIdx >= 0 ? [{
                            id: 'fb_phone', label: 'Phone / ID', source: 'line', match: 'all', role: 'phone',
                            extract: 'segment', separator: ' - ', segmentIndex: phoneIdx, example: parts[phoneIdx]
                        }] : []),
                        {
                            id: 'fb_url', label: 'Website / social link', source: 'line', match: 'all', role: 'website',
                            extract: 'regex', pattern: '(https?:\\/\\/)?(www\\.)?[a-z0-9][-a-z0-9.]*\\.[a-z]{2,}(?:\\/[^\\s-]*)?', example: parsed.facebookUrl
                        },
                        {
                            id: 'fb_name', label: 'Person name', source: 'line', match: 'all', role: 'name',
                            extract: 'segment', separator: ' - ', segmentIndex: nameIdx >= 0 ? nameIdx : 2, example: parsed.name
                        }
                    ]
                };
            }

            if (line.includes(' - ')) {
                const parts = line.split(/\s*-\s*/).map(p => p.trim()).filter(Boolean);
                const fields = [];
                parts.forEach((part, i) => {
                    if (extractWebUrl(part)) {
                        fields.push({
                            id: 'seg_url_' + i, label: 'Website / social link', source: 'line', match: 'all', role: 'website',
                            extract: 'regex', pattern: '(https?:\\/\\/)?(www\\.)?[a-z0-9][-a-z0-9.]*\\.[a-z]{2,}(?:\\/[^\\s-]*)?', example: part
                        });
                    } else if (isEmailFormValue(part) || extractEmailFromValue(part)) {
                        fields.push({
                            id: 'seg_email_' + i, label: 'Email', source: 'line', match: 'all', role: 'email',
                            extract: isEmailFormValue(part) ? 'segment' : 'regex',
                            separator: ' - ', segmentIndex: i,
                            pattern: isEmailFormValue(part) ? undefined : EMAIL_EXTRACT_PATTERN,
                            example: extractEmailFromValue(part) || part
                        });
                    } else if (/^\d{9,13}$/.test(part.replace(/\D/g, ''))) {
                        fields.push({
                            id: 'seg_phone_' + i, label: 'Phone', source: 'line', match: 'all', role: 'phone',
                            extract: 'segment', separator: ' - ', segmentIndex: i, example: part
                        });
                    } else if (isValidPersonName(part)) {
                        fields.push({
                            id: 'seg_name_' + i, label: 'Name', source: 'line', match: 'all', role: 'name',
                            extract: 'segment', separator: ' - ', segmentIndex: i, example: part
                        });
                    }
                });
                if (fields.length) {
                    return { recordStructure: 'delimited_row', recordDescription: 'Dash-separated record fields', fields };
                }
            }
            return null;
        };

        const getRowDisplayName = (columns, rowObj) => {
            let first = '';
            let last = '';
            let display = '';
            const entries = columns?.length
                ? columns.map(c => [c, rowObj[c]])
                : Object.entries(rowObj).filter(([k]) => k !== '_table');

            entries.forEach(([col, raw]) => {
                if (raw == null || raw === '') return;
                const val = String(raw).trim();
                if (!val) return;
                const cl = String(col).toLowerCase();
                if (/^first.?name|fname|given.?name$/i.test(cl)) first = val;
                else if (/^last.?name|lname|surname|family.?name$/i.test(cl)) last = val;
                else if (COL_PATTERNS.name.test(cl) && !display && isValidPersonName(val)) display = val;
                else if (COL_PATTERNS.username.test(cl) && !display && isValidPersonName(val)) display = val;
            });

            const combined = `${first} ${last}`.trim();
            if (isValidPersonName(combined)) return combined;
            if (isValidPersonName(display)) return display;
            for (const [, raw] of entries) {
                const val = String(raw || '').trim();
                const parsed = parseCompositeIdentityLine(val);
                if (parsed?.name && isValidPersonName(parsed.name)) return parsed.name;
            }
            for (const [, raw] of entries) {
                const val = String(raw || '').trim();
                if (val.includes('@')) {
                    const local = val.split('@')[0];
                    if (isValidPersonName(local)) return local;
                }
            }
            for (const [col, raw] of entries) {
                const val = String(raw || '').trim();
                if (COL_PATTERNS.username.test(col) && isValidPersonName(val)) return val;
            }
            for (const [, raw] of entries) {
                const val = String(raw || '').trim();
                if (val.length >= 2 && isValidPersonName(val) && !/^[\d\-./\\|:]+$/.test(val)) return val;
            }
            return '';
        };

        const isMappedColumn = (col) => {
            const cl = String(col).toLowerCase();
            return Object.values(COL_PATTERNS).some(p => p.test(cl)) ||
                /^id$/i.test(cl);
        };

        const pushCustomField = (record, title, value) => {
            if (value == null || value === '') return;
            const v = String(value).trim();
            if (!v) return;
            const t = String(title).trim();
            if (record.customFields.some(f => f.title.toLowerCase() === t.toLowerCase() && f.value === v)) return;
            const singletonTitles = /^(national id|gender|age|street|city|tribe|parent|guardian|neighborhood|house number|date of birth)$/i;
            if (singletonTitles.test(t) && record.customFields.some(f => f.title.toLowerCase() === t.toLowerCase())) return;
            record.customFields.push({ title: t, value: v });
        };

        const findCustomFieldValue = (obj, pattern) => {
            const fields = obj?.customFields || [];
            const f = fields.find(field => pattern.test(String(field.title || '')));
            return f?.value ? String(f.value).trim() : '';
        };

        const takeCustomFieldValue = (record, pattern) => {
            const fields = record?.customFields || [];
            const idx = fields.findIndex(field => pattern.test(String(field.title || '')));
            if (idx < 0) return '';
            const val = String(fields[idx].value || '').trim();
            fields.splice(idx, 1);
            return val;
        };

        const normalizeGenderDisplay = (val) => {
            const v = String(val || '').trim();
            if (!v) return '';
            const lower = v.toLowerCase();
            const map = {
                m: 'Male', male: 'Male', man: 'Male', boy: 'Male',
                f: 'Female', female: 'Female', woman: 'Female', girl: 'Female',
                nb: 'Non-binary', 'non-binary': 'Non-binary', nonbinary: 'Non-binary',
                other: 'Other', unknown: 'Unknown',
                'ז': 'Male', 'נ': 'Female', 'זכר': 'Male', 'נקבה': 'Female'
            };
            return map[lower] || (v.charAt(0).toUpperCase() + v.slice(1));
        };

        const computeAgeFromDob = (dobStr) => {
            const raw = String(dobStr || '').trim();
            if (!raw) return null;
            const now = new Date();
            let birth = null;
            if (/^\d{4}$/.test(raw)) {
                birth = new Date(parseInt(raw, 10), 0, 1);
            } else {
                const iso = raw.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/);
                if (iso) birth = new Date(+iso[1], +iso[2] - 1, +iso[3]);
                const dmy = raw.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/);
                if (!birth && dmy) birth = new Date(+dmy[3], +dmy[2] - 1, +dmy[1]);
                if (!birth) {
                    const parsed = Date.parse(raw);
                    if (!Number.isNaN(parsed)) birth = new Date(parsed);
                }
            }
            if (!birth || Number.isNaN(birth.getTime())) return null;
            let age = now.getFullYear() - birth.getFullYear();
            const m = now.getMonth() - birth.getMonth();
            if (m < 0 || (m === 0 && now.getDate() < birth.getDate())) age--;
            return age >= 0 && age <= 130 ? age : null;
        };

        const getPersonGender = (obj) => {
            const direct = normalizeGenderDisplay(obj?.gender);
            if (direct) return direct;
            const fromField = findCustomFieldValue(obj, /^(gender|sex|מין)$/i);
            return normalizeGenderDisplay(fromField);
        };

        const getPersonAge = (obj) => {
            const ageField = findCustomFieldValue(obj, /^age$/i);
            if (ageField && /^\d{1,3}$/.test(ageField)) return parseInt(ageField, 10);
            const fromDob = computeAgeFromDob(obj?.dob);
            return fromDob != null ? fromDob : null;
        };

        const formatNaturalContact = (record) => {
            const emails = [];
            const phones = [];
            const pushUnique = (arr, val) => {
                const v = String(val || '').trim();
                if (v && !arr.includes(v)) arr.push(v);
            };
            (record.matchKeys?.emails || []).forEach(e => pushUnique(emails, e));
            (record.matchKeys?.phones || []).forEach(p => pushUnique(phones, p));
            String(record.contact || '').split(/[,;·|]/).forEach(part => {
                const v = part.trim();
                if (!v) return;
                if (v.includes('@')) pushUnique(emails, v);
                else if (/[\d]{7,}/.test(v)) pushUnique(phones, v);
            });
            findCustomFieldValue(record, /email/i) && pushUnique(emails, findCustomFieldValue(record, /email/i));
            const parts = [];
            if (phones[0]) parts.push(phones[0]);
            if (emails[0]) parts.push(emails[0]);
            return parts.join(' · ') || String(record.contact || '').trim();
        };

        const assembleNaturalLocation = (record) => {
            if (record.location?.trim()) return record.location.trim();
            const city = findCustomFieldValue(record, /^city$/i);
            const street = findCustomFieldValue(record, /^street$/i);
            const neighborhood = findCustomFieldValue(record, /^neighborhood$/i);
            const tribe = findCustomFieldValue(record, /^tribe$/i);
            const house = findCustomFieldValue(record, /^house number$/i);
            const parts = [];
            if (street) parts.push(house ? `${street} ${house}` : street);
            else if (house) parts.push(house);
            if (neighborhood && neighborhood !== city) parts.push(neighborhood);
            if (city) parts.push(city);
            if (!parts.length && tribe) parts.push(tribe);
            return parts.join(', ');
        };

        const buildNaturalPersonBio = (record) => {
            if (record.bio?.trim()) return record.bio.trim();
            const bits = [];
            const gender = getPersonGender(record);
            const age = getPersonAge(record);
            if (gender && age != null) bits.push(`${gender}, ${age} years old`);
            else if (gender) bits.push(gender);
            else if (age != null) bits.push(`${age} years old`);
            if (record.nationality) bits.push(`Citizenship: ${record.nationality}`);
            const loc = assembleNaturalLocation(record);
            if (loc) bits.push(`Lives in ${loc}`);
            const parent = findCustomFieldValue(record, /parent|guardian/i);
            if (parent) bits.push(`Parent/guardian: ${parent}`);
            const tribe = findCustomFieldValue(record, /^tribe$/i);
            if (tribe) bits.push(`Tribe: ${tribe}`);
            const nid = findCustomFieldValue(record, /national.?id/i);
            if (nid) bits.push(`National ID: ${nid}`);
            if (record.occupation) bits.push(`Occupation: ${record.occupation}`);
            return bits.length ? bits.join('. ') + '.' : '';
        };

        const enrichPersonImportRecord = (record) => {
            if (record.type && record.type !== 'person') return record;
            record.type = 'person';
            if (!Array.isArray(record.customFields)) record.customFields = [];

            const gender = getPersonGender(record);
            if (gender && !findCustomFieldValue(record, /^(gender|sex)$/i)) {
                pushCustomField(record, 'Gender', gender);
            }

            const age = getPersonAge(record);
            if (age != null && !findCustomFieldValue(record, /^age$/i)) {
                pushCustomField(record, 'Age', String(age));
            }

            const loc = assembleNaturalLocation(record);
            if (loc) record.location = loc;

            const country = findCustomFieldValue(record, /^country$/i);
            const locale = findCustomFieldValue(record, /^locale$/i);
            if (!record.nationality && country) record.nationality = country;
            else if (!record.nationality && locale) {
                const code = normalizeCountryToken(locale);
                record.nationality = COUNTRY_LABELS[code] || locale;
            }

            record.contact = formatNaturalContact(record);
            record.bio = buildNaturalPersonBio(record);

            const usedTitles = new Set(['gender', 'sex', 'age', 'city', 'street', 'neighborhood', 'house number', 'country', 'locale']);
            record.customFields = record.customFields.filter(f => {
                const t = String(f.title || '').toLowerCase();
                if (usedTitles.has(t) && ['gender', 'sex', 'age'].includes(t)) return true;
                return true;
            });
            return record;
        };

        const enrichPersonDossier = (doc, fast = false) => {
            if ((doc.type || 'person') !== 'person' || doc.isDefault) return doc;
            if (fast) return doc;
            if (!Array.isArray(doc.customFields)) doc.customFields = [];
            const asRecord = {
                type: 'person',
                name: doc.name,
                dob: doc.dob,
                nationality: doc.nationality,
                location: doc.location,
                occupation: doc.occupation,
                contact: doc.contact,
                bio: doc.bio,
                customFields: doc.customFields.map(f => ({ title: f.title, value: f.value })),
                matchKeys: { emails: [], phones: [] }
            };
            enrichPersonImportRecord(asRecord);
            doc.location = asRecord.location || doc.location;
            doc.nationality = asRecord.nationality || doc.nationality;
            doc.contact = asRecord.contact || doc.contact;
            doc.bio = asRecord.bio || doc.bio;
            const gender = getPersonGender(asRecord);
            const age = getPersonAge(asRecord);
            if (gender && !findCustomFieldValue(doc, /^(gender|sex)$/i)) {
                doc.customFields.push({ id: uid(), title: 'Gender', value: gender });
            }
            if (age != null && !findCustomFieldValue(doc, /^age$/i)) {
                doc.customFields.push({ id: uid(), title: 'Age', value: String(age) });
            }
            return doc;
        };

        const getPersonPreviewSubtitle = (obj) => {
            const parts = [];
            const gender = getPersonGender(obj);
            const age = getPersonAge(obj);
            if (gender) parts.push(gender);
            if (age != null) parts.push(`${age} yrs`);
            return parts.join(' · ');
        };

        const getPersonPortraitCaption = (obj) => {
            const name = String(obj?.name || '').trim() || 'Unknown';
            const gender = getPersonGender(obj) || '';
            const age = getPersonAge(obj);
            const genderLine = gender
                ? (age != null ? `${gender} · ${age} yrs` : gender)
                : (age != null ? `${age} yrs` : '');
            return { name, gender, genderLine };
        };

        const applyPersonPortraitCaption = (doc, nameEl, genderEl, captionEl) => {
            const isPerson = (doc?.type || 'person') === 'person';
            if (!isPerson) {
                if (nameEl) nameEl.textContent = doc?.name || '';
                if (genderEl) genderEl.textContent = '';
                if (captionEl) captionEl.style.display = nameEl?.textContent ? '' : 'none';
                return;
            }
            const cap = getPersonPortraitCaption(doc);
            if (nameEl) nameEl.textContent = cap.name;
            if (genderEl) {
                genderEl.textContent = cap.genderLine;
                genderEl.style.display = cap.genderLine ? '' : 'none';
            }
            if (captionEl) captionEl.style.display = (cap.name || cap.genderLine) ? '' : 'none';
        };

        const touchPersonImportMetaFast = (record) => {
            if (record.type && record.type !== 'person') return record;
            const gender = getPersonGender(record);
            if (gender && !findCustomFieldValue(record, /^(gender|sex)$/i)) {
                pushCustomField(record, 'Gender', gender);
            }
            const age = getPersonAge(record);
            if (age != null && !findCustomFieldValue(record, /^age$/i)) {
                pushCustomField(record, 'Age', String(age));
            }
            if (!record.location) {
                const loc = assembleNaturalLocation(record);
                if (loc) record.location = loc;
            }
            return record;
        };

        const buildPersonPreviewItems = (rec) => {
            if (!rec) return [];
            const items = [];
            if (rec.name) items.push({ label: 'Name', value: rec.name, hero: true });
            const gender = getPersonGender(rec);
            if (gender) items.push({ label: 'Gender', value: gender, hero: true });
            const age = getPersonAge(rec);
            if (age != null) items.push({ label: 'Age', value: String(age), hero: true, ltr: true });
            if (rec.location) items.push({ label: 'Location', value: rec.location });
            if (rec.contact) items.push({ label: 'Contact', value: rec.contact, ltr: true });
            if (rec.dob) items.push({ label: 'Date of birth', value: rec.dob, ltr: true });
            if (rec.nationality) items.push({ label: 'Nationality', value: rec.nationality });
            (rec.customFields || []).forEach(f => {
                const t = String(f.title || '').toLowerCase();
                if (/^(gender|sex|age)$/i.test(t)) return;
                if (items.some(i => i.label === f.title && i.value === f.value)) return;
                items.push({
                    label: f.title,
                    value: f.value,
                    ltr: /^[\d+\-\s()@.]+$/.test(String(f.value))
                });
            });
            return items;
        };

        const renderImportPreviewItemsHtml = (items) => {
            if (!Array.isArray(items)) return '<div class="import-config-desc">No preview — adjust field roles above.</div>';
            if (!items.length) return '<div class="import-config-desc">No preview — adjust field roles above.</div>';
            const hero = items.filter(i => i.hero);
            const rest = items.filter(i => !i.hero);
            const renderItem = (p) => `
                <div class="import-config-preview-item${p.hero ? ' is-hero' : ''}">
                    <div class="label">${escapeHtml(p.label)}</div>
                    <div class="value${p.ltr ? ' ltr' : ''}">${escapeHtml(String(p.value))}</div>
                </div>`;
            return (hero.length ? `<div class="import-config-preview-hero-row">${hero.map(renderItem).join('')}</div>` : '')
                + (rest.length ? rest.map(renderItem).join('') : '');
        };

        const addLinkIfNew = (record, url, label) => {
            const u = normalizeProfileUrl(url);
            if (!u || record.links.some(l => l.url === u)) return;
            record.links.push({ url: u, label: label || 'Link' });
        };

        const finalizeImportRecord = (record, columns, rowObj, file, batch, opts = {}) => {
            const fast = !!opts.fast;
            let fbId = '';
            const entries = columns?.length
                ? columns.map(c => [c, rowObj[c]])
                : Object.entries(rowObj).filter(([k]) => k !== '_table');

            entries.forEach(([col, raw]) => {
                if (raw == null || raw === '') return;
                const val = String(raw).trim();
                if (!val) return;
                const webUrl = extractWebUrl(val);
                if (webUrl) addLinkIfNew(record, webUrl, linkLabelForUrl(webUrl));
                if (COL_PATTERNS.fbId.test(col) || (col.toLowerCase() === 'id' && /^\d+$/.test(val))) {
                    fbId = fbId || val.replace(/\D/g, '');
                }
            });

            if (fbId) {
                pushCustomField(record, 'Facebook ID', fbId);
                const fbUrl = buildFacebookProfileUrl(fbId);
                if (fbUrl) addLinkIfNew(record, fbUrl, 'Facebook');
            }

            record.dbSource = buildDbSource(file, batch || { format: 'sqlite', table: '' }, rowObj, fast);

            if (!fast) {
                Object.entries(record.dbSource.unmapped || {}).forEach(([k, v]) => {
                    pushCustomField(record, k, v);
                });
            }

            record.matchKeys = record.matchKeys || { emails: [], phones: [], usernames: [], fbIds: [] };
            record.matchKeys.fbIds = fbId ? [fbId] : (record.matchKeys.fbIds || []);
            professionalizeMappedPersona(record, rowObj);

            if (!isValidPersonName(record.name)) {
                record.name = record.matchKeys.usernames.find(isValidPersonName)
                    || (record.matchKeys.emails[0] ? record.matchKeys.emails[0].split('@')[0] : '')
                    || '';
            }
            if (!isValidPersonName(record.name)) {
                const rawLine = rowObj?._rawLine || record.dbSource?.rawLine || record.dbSource?.row?._rawLine;
                if (rawLine) {
                    const parsed = parseCompositeIdentityLine(String(rawLine));
                    if (parsed?.name && isValidPersonName(parsed.name)) record.name = parsed.name;
                }
            }
            if (!isValidPersonName(record.name)) return null;

            if (fast) touchPersonImportMetaFast(record);
            else enrichPersonImportRecord(record);
            try {
                record.searchText = buildDossierSearchIndexFast(record).text.slice(0, 900);
            } catch (e) { /* ignore */ }
            return record;
        };

        const compactDbRow = (row) => {
            if (!row || typeof row !== 'object') return {};
            const out = {};
            Object.entries(row).forEach(([k, v]) => {
                if (v == null || v === '') return;
                const s = String(v);
                out[k] = s.length > 800 ? s.slice(0, 800) + '…' : v;
            });
            return out;
        };

        const buildDbSource = (file, batch, rowObj, fast = false) => {
            if (fast) {
                const rawLine = rowObj?._rawLine ? String(rowObj._rawLine).trim() : '';
                const row = {};
                if (rowObj && typeof rowObj === 'object') {
                    Object.entries(rowObj).forEach(([k, v]) => {
                        if (k === '_table' || v == null || v === '') return;
                        const s = String(v).trim();
                        if (!s) return;
                        row[k] = s.length > 800 ? s.slice(0, 800) + '…' : v;
                    });
                }
                if (rawLine && !row._rawLine) row._rawLine = rawLine;
                return {
                    fileName: file?.name || '',
                    format: batch?.format || '',
                    formatLabel: batch?.formatLabel || '',
                    table: batch?.table || '',
                    unmapped: Object.keys(row).length ? { ...row } : (rawLine ? { _rawLine: rawLine } : {}),
                    row,
                    rawLine: rawLine || undefined
                };
            }
            const columns = batch.columns?.length ? batch.columns : Object.keys(rowObj).filter(k => k !== '_table');
            const unmapped = {};
            const row = {};
            columns.forEach(col => {
                const val = rowObj[col];
                if (val == null || val === '') return;
                const s = String(val);
                const stored = s.length > 800 ? s.slice(0, 800) + '…' : val;
                row[col] = stored;
                if (!isMappedColumn(col)) {
                    unmapped[col] = stored;
                }
            });
            return {
                fileName: file?.name || '',
                format: batch.format || '',
                formatLabel: batch.formatLabel || '',
                table: batch.table || '',
                unmapped,
                row
            };
        };

        const mergeRawLineText = (a, b) => {
            const chunks = [a, b].filter(Boolean).map(s => String(s).trim()).filter(Boolean);
            if (!chunks.length) return undefined;
            const seen = new Set();
            const out = [];
            chunks.join('\n').split(/\r?\n/).forEach(line => {
                const t = line.trim();
                if (t && !seen.has(t)) { seen.add(t); out.push(t); }
            });
            return out.length ? out.join('\n') : undefined;
        };

        const mergeDbSource = (existing, incoming) => {
            if (!incoming) return existing || null;
            if (!existing) return incoming;
            const sources = [...(existing.sources || [existing].filter(s => s.table))];
            if (incoming.table && !sources.some(s => s.table === incoming.table && s.fileName === incoming.fileName)) {
                sources.push({ fileName: incoming.fileName, format: incoming.format, table: incoming.table });
            }
            const existRaw = existing.rawLine || existing.row?._rawLine || existing.unmapped?._rawLine || '';
            const incRaw = incoming.rawLine || incoming.row?._rawLine || incoming.unmapped?._rawLine || '';
            const rawLine = mergeRawLineText(existRaw, incRaw);
            const row = { ...(existing.row || {}), ...(incoming.row || {}) };
            const unmapped = { ...(existing.unmapped || {}), ...(incoming.unmapped || {}) };
            if (rawLine) {
                row._rawLine = rawLine;
                unmapped._rawLine = rawLine;
            }
            return {
                fileName: incoming.fileName || existing.fileName,
                format: incoming.format || existing.format,
                formatLabel: incoming.formatLabel || existing.formatLabel,
                table: incoming.table || existing.table,
                unmapped,
                row,
                rawLine,
                sources: sources.slice(-8)
            };
        };

        const buildFullDbRow = (doc) => {
            const src = doc.dbSource;
            if (src?.row && Object.keys(src.row).length) return src.row;

            const row = { ...(src?.unmapped || {}) };
            const add = (k, v) => {
                if (v == null || String(v).trim() === '') return;
                if (row[k] === undefined) row[k] = v;
            };

            (doc.customFields || []).forEach(f => add(f.title, f.value));
            add('name', doc.name);
            add('codename', doc.codename);
            add('occupation', doc.occupation);
            add('aliases', doc.aliases);
            add('dob', doc.dob);
            add('location', doc.location);
            add('website', doc.website);
            add('contact', doc.contact);
            add('bio', doc.bio);
            (doc.links || []).forEach((l, i) => add(l.label || `link_${i + 1}`, l.url));
            return row;
        };

        const getDossierCardSubtitle = (doc) => {
            if ((doc.type || 'person') === 'person' && !doc.isDefault) {
                const personLine = getPersonPreviewSubtitle(doc);
                if (personLine) return personLine;
            }
            if (doc.codename) return doc.codename;
            const cf = doc.customFields || [];
            const username = cf.find(f => /username|login|handle|user.?name/i.test(String(f.title || '')));
            if (username?.value) return '@' + String(username.value).trim();
            if (doc.contact && doc.contact.includes('@')) return doc.contact.split(/[,;·]/)[0].trim();
            const fb = (doc.links || []).find(l => /facebook\.com/i.test(String(l.url || '')));
            if (fb) return String(fb.url).replace(/^https?:\/\//i, '');
            const gender = cf.find(f => /^gender$/i.test(String(f.title || '')));
            if (gender?.value && doc.location) return String(gender.value) + ' · ' + doc.location;
            if (gender?.value) return String(gender.value);
            return doc.occupation || doc.location || '';
        };

        const uid = () => 'id_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7);

        const detectLinkPlatform = (url) => {
            const u = String(url || '').toLowerCase();
            if (/github\.com/.test(u)) return 'github';
            if (/^(?:https?:\/\/)?(?:www\.)?(?:twitter|x)\.com/.test(u)) return 'twitter';
            if (/linkedin\.com/.test(u)) return 'linkedin';
            if (/instagram\.com/.test(u)) return 'instagram';
            if (/youtube\.com|youtu\.be/.test(u)) return 'youtube';
            if (/discord\.(?:gg|com)/.test(u)) return 'discord';
            if (/t\.me|telegram\./.test(u)) return 'telegram';
            if (/facebook\.com|fb\.com/.test(u)) return 'facebook';
            if (/reddit\.com/.test(u)) return 'reddit';
            if (/tiktok\.com/.test(u)) return 'tiktok';
            if (/twitch\.tv/.test(u)) return 'twitch';
            if (/mailto:/.test(u)) return 'email';
            return 'link';
        };

        const PLATFORM_LABELS = {
            github: 'GitHub', twitter: 'X / Twitter', linkedin: 'LinkedIn', instagram: 'Instagram',
            youtube: 'YouTube', discord: 'Discord', telegram: 'Telegram', facebook: 'Facebook',
            reddit: 'Reddit', tiktok: 'TikTok', twitch: 'Twitch', email: 'Email', link: 'Link'
        };

        const getFileIconSvg = (file) => {
            const name = (file.name || '').toLowerCase();
            const mime = (file.mime || '').toLowerCase();
            if (mime.startsWith('image/') || /\.(png|jpe?g|gif|webp|svg)$/.test(name)) {
                return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m21 15-5-5L5 21"/></svg>';
            }
            if (mime.includes('pdf') || name.endsWith('.pdf')) {
                return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>';
            }
            if (/zip|rar|7z|tar|gz/.test(mime) || /\.(zip|rar|7z|tar|gz)$/.test(name)) {
                return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 8v13H3V8"/><path d="M1 3h22v5H1z"/><path d="M10 12h4"/></svg>';
            }
            return getSocialIconSvg('link');
        };

        const detectVideoPlatform = (url) => {
            const u = String(url || '').toLowerCase();
            if (/youtube\.com|youtu\.be/.test(u)) return 'youtube';
            if (/vimeo\.com/.test(u)) return 'link';
            if (/twitch\.tv/.test(u)) return 'twitch';
            return 'link';
        };

        const getSocialIconSvg = (platform) => {
            const icons = {
                github: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 0C5.37 0 0 5.37 0 12c0 5.31 3.435 9.795 8.205 11.385.6.105.825-.255.825-.57 0-.285-.015-1.23-.015-2.235-3.015.555-3.795-.735-4.035-1.41-.135-.345-.72-1.41-1.23-1.695-.42-.225-1.02-.78-.015-.795.945-.015 1.62.87 1.845 1.23 1.08 1.815 2.805 1.305 3.495.99.105-.78.42-1.305.765-1.605-2.67-.3-5.46-1.335-5.46-5.925 0-1.305.465-2.385 1.23-3.225-.12-.3-.54-1.53.12-3.18 0 0 1.005-.315 3.3 1.23.96-.27 1.98-.405 3-.405s2.04.135 3 .405c2.295-1.56 3.3-1.23 3.3-1.23.66 1.65.24 2.88.12 3.18.765.84 1.23 1.905 1.23 3.225 0 4.605-2.805 5.625-5.475 5.925.435.375.81 1.095.81 2.22 0 1.605-.015 2.895-.015 3.3 0 .315.225.69.825.57A12.02 12.02 0 0024 12c0-6.63-5.37-12-12-12z"/></svg>',
                twitter: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/></svg>',
                linkedin: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433a2.062 2.062 0 01-2.063-2.065 2.064 2.064 0 114.127 0 2.063 2.063 0 01-2.064 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z"/></svg>',
                instagram: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zM12 0C8.741 0 8.333.014 7.053.072 2.695.272.273 2.69.073 7.052.014 8.333 0 8.741 0 12c0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98C8.333 23.986 8.741 24 12 24c3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98C15.668.014 15.259 0 12 0zm0 5.838a6.162 6.162 0 100 12.324 6.162 6.162 0 000-12.324zM12 16a4 4 0 110-8 4 4 0 010 8zm6.406-11.845a1.44 1.44 0 100 2.881 1.44 1.44 0 000-2.881z"/></svg>',
                youtube: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M23.498 6.186a3.016 3.016 0 00-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 00.502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 002.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 002.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z"/></svg>',
                discord: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M20.317 4.3698a19.7913 19.7913 0 00-4.8851-1.5152.0741.0741 0 00-.0785.0371c-.211.3753-.4447.8648-.6083 1.2495-1.8447-.2762-3.68-.2762-5.4868 0-.1636-.3933-.4058-.8742-.6177-1.2495a.077.077 0 00-.0785-.037 19.7363 19.7363 0 00-4.8852 1.515.0699.0699 0 00-.0321.0277C.5334 9.0458-.319 13.5799.0992 18.0578a.0824.0824 0 00.0312.0561c2.0528 1.5076 4.0413 2.4228 5.9929 3.0294a.0777.0777 0 00.0842-.0276c.4616-.6304.8731-1.2952 1.226-1.9942a.076.076 0 00-.0416-.1057c-.6528-.2476-1.2743-.5495-1.8722-.8923a.077.077 0 01-.0076-.1277c.1258-.0943.2517-.1923.3718-.2914a.0743.0743 0 01.0776-.0105c3.9278 1.7933 8.18 1.7933 12.0614 0a.0739.0739 0 01.0785.0095c.1202.099.246.1981.3728.2924a.077.077 0 01-.0066.1276 12.2986 12.2986 0 01-1.873.8914.0766.0766 0 00-.0407.1067c.3604.698.7719 1.3628 1.225 1.9932a.076.076 0 00.0842.0286c1.961-.6067 3.9495-1.5219 6.0023-3.0294a.077.077 0 00.0313-.0552c.5004-5.177-.8382-9.6739-3.5485-13.6604a.061.061 0 00-.0312-.0286zM8.02 15.3312c-1.1825 0-2.1569-1.0857-2.1569-2.419 0-1.3332.9555-2.4189 2.157-2.4189 1.2108 0 2.1757 1.0952 2.1568 2.419 0 1.3332-.9555 2.4189-2.1569 2.4189zm7.9748 0c-1.1825 0-2.1569-1.0857-2.1569-2.419 0-1.3332.9554-2.4189 2.1569-2.4189 1.2108 0 2.1757 1.0952 2.1568 2.419 0 1.3332-.946 2.4189-2.1568 2.4189z"/></svg>',
                telegram: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M11.944 0A12 12 0 000 12a12 12 0 0012 12 12 12 0 0012-12A12 12 0 0012 0a12 12 0 00-.056 0zm4.962 7.224c.1-.002.321.023.465.14a.506.506 0 01.171.325c.016.093.036.306.02.472-.18 1.898-.962 6.502-1.36 8.627-.168.9-.499 1.201-.82 1.23-.696.065-1.225-.46-1.9-.902-1.056-.693-1.653-1.124-2.678-1.8-1.185-.78-.417-1.21.258-1.91.177-.184 3.247-2.977 3.307-3.23.007-.032.014-.15-.056-.212s-.174-.041-.249-.024c-.106.024-1.793 1.14-5.061 3.345-.48.33-.913.49-1.302.48-.428-.008-1.252-.241-1.865-.44-.752-.245-1.349-.374-1.297-.789.027-.216.325-.437.893-.663 3.498-1.524 5.83-2.529 6.998-3.014 3.332-1.386 4.025-1.627 4.476-1.635z"/></svg>',
                facebook: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z"/></svg>',
                reddit: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 0A12 12 0 000 12a12 12 0 0012 12 12 12 0 0012-12A12 12 0 0012 0zm5.01 4.744c.688 0 1.25.561 1.25 1.249a1.25 1.25 0 11-2.498 0c0-.688.562-1.249 1.25-1.249zm-10.02 0c.688 0 1.25.561 1.25 1.249a1.25 1.25 0 11-2.498 0c0-.688.562-1.249 1.25-1.249zM12 6.865c-2.89 0-5.399 1.614-6.702 4.002-.087.168-.087.368 0 .536C6.601 13.79 9.11 15.404 12 15.404s5.399-1.614 6.702-4.001c.087-.168.087-.368 0-.536C17.399 8.479 14.89 6.865 12 6.865z"/></svg>',
                tiktok: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12.525.02c1.31-.02 2.61-.01 3.91-.02.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.24 1.79v4.03c-1.44-.05-2.89-.35-4.2-.97-.57-.26-1.1-.59-1.62-.93-.01 3.36.01 6.72-.02 10.08-.08 1.4-.54 2.79-1.35 3.94-1.31 1.92-3.58 3.17-5.91 3.21-1.43.08-2.86-.31-4.08-1.03-2.02-1.19-3.44-3.37-3.65-5.71-.02-.5-.03-1-.01-1.49.18-1.9 1.12-3.72 2.58-4.96 1.66-1.44 3.98-2.13 6.15-1.72.02 1.48-.04 2.96-.04 4.44-.99-.32-2.15-.09-3.02.74-.63.66-.98 1.57-.88 2.49.13 1.23 1.05 2.3 2.25 2.66 1.14.34 2.43.08 3.28-.76.63-.66.98-1.57.88-2.49-.01-.84-.31-1.65-.84-2.27-.01-2.89 0-5.78-.02-8.67z"/></svg>',
                twitch: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M11.571 4.714h1.715v5.143H11.57zm4.715 0H18v5.143h-1.714zM6 0L1.714 4.286v15.428h5.143V24l4.286-4.286h3.428L22.286 12V0zm14.571 11.143l-3.428 3.428h-3.429l-3 3v-3H6.857V1.714h13.714z"/></svg>',
                email: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="2" y="4" width="20" height="16" rx="2"/><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/></svg>',
                link: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M10 13a5 5 0 007.54.54l3-3a5 5 0 00-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 00-7.54-.54l-3 3a5 5 0 007.07 7.07l1.71-1.71"/></svg>'
            };
            return icons[platform] || icons.link;
        };

        const renderCustomFieldsForm = () => {
            const host = document.getElementById('formCustomFieldsList');
            if (!host) return;
            host.innerHTML = '';
            customFields.forEach((field, idx) => {
                const row = document.createElement('div');
                row.className = 'form-dynamic-row custom-row';
                row.innerHTML = `
                    <input type="text" placeholder="Field title" value="${escapeHtml(field.title)}" data-idx="${idx}" data-key="title">
                    <input type="text" placeholder="Value / information" value="${escapeHtml(field.value)}" data-idx="${idx}" data-key="value">
                    <button type="button" class="btn btn-ghost btn-ghost-danger" data-remove="${idx}">Remove</button>`;
                row.querySelectorAll('input').forEach(inp => {
                    inp.addEventListener('input', () => {
                        customFields[idx][inp.dataset.key] = inp.value;
                        updateFormPreview();
                    });
                });
                row.querySelector('[data-remove]').onclick = () => {
                    customFields.splice(idx, 1);
                    renderCustomFieldsForm();
                };
                host.appendChild(row);
            });
        };

        const addCustomField = () => {
            customFields.push({ id: uid(), title: '', value: '' });
            renderCustomFieldsForm();
        };
        window.addCustomField = addCustomField;

        const renderLinksForm = () => {
            const host = document.getElementById('formLinksList');
            if (!host) return;
            host.innerHTML = '';
            dossierLinks.forEach((link, idx) => {
                const platform = detectLinkPlatform(link.url);
                const row = document.createElement('div');
                row.className = 'form-dynamic-row links-row';
                row.innerHTML = `
                    <div class="form-link-icon" data-icon="${idx}">${getSocialIconSvg(platform)}</div>
                    <input type="url" placeholder="https://github.com/username" value="${escapeHtml(link.url)}" data-idx="${idx}" data-key="url">
                    <input type="text" placeholder="Label (optional)" value="${escapeHtml(link.label || '')}" data-idx="${idx}" data-key="label">
                    <button type="button" class="btn btn-ghost btn-ghost-danger" data-remove="${idx}">Remove</button>`;
                const urlInput = row.querySelector('[data-key="url"]');
                urlInput.addEventListener('input', () => {
                    dossierLinks[idx].url = urlInput.value;
                    row.querySelector('[data-icon]').innerHTML = getSocialIconSvg(detectLinkPlatform(urlInput.value));
                });
                row.querySelector('[data-key="label"]').addEventListener('input', (e) => {
                    dossierLinks[idx].label = e.target.value;
                });
                row.querySelector('[data-remove]').onclick = () => {
                    dossierLinks.splice(idx, 1);
                    renderLinksForm();
                };
                host.appendChild(row);
            });
        };

        const addDossierLink = () => {
            dossierLinks.push({ id: uid(), url: '', label: '' });
            renderLinksForm();
        };
        window.addDossierLink = addDossierLink;

        const renderVideosForm = () => {
            const host = document.getElementById('formVideosList');
            if (!host) return;
            host.innerHTML = '';
            dossierVideos.forEach((vid, idx) => {
                const row = document.createElement('div');
                row.className = 'form-dynamic-row videos-row';
                const platform = detectVideoPlatform(vid.url);
                row.innerHTML = `
                    <div class="form-link-icon" data-icon="${idx}">${getSocialIconSvg(platform)}</div>
                    <input type="url" placeholder="YouTube or video URL" value="${escapeHtml(vid.url)}" data-idx="${idx}" data-key="url">
                    <input type="text" placeholder="Title (optional)" value="${escapeHtml(vid.title || '')}" data-idx="${idx}" data-key="title">
                    <button type="button" class="btn btn-ghost btn-ghost-danger" data-remove="${idx}">Remove</button>`;
                const urlInput = row.querySelector('[data-key="url"]');
                urlInput.addEventListener('input', () => {
                    dossierVideos[idx].url = urlInput.value;
                    row.querySelector('[data-icon]').innerHTML = getSocialIconSvg(detectVideoPlatform(urlInput.value));
                });
                row.querySelector('[data-key="title"]').addEventListener('input', (e) => {
                    dossierVideos[idx].title = e.target.value;
                });
                row.querySelector('[data-remove]').onclick = () => {
                    dossierVideos.splice(idx, 1);
                    renderVideosForm();
                };
                host.appendChild(row);
            });
        };

        const addDossierVideo = () => {
            dossierVideos.push({ id: uid(), url: '', title: '' });
            renderVideosForm();
        };
        window.addDossierVideo = addDossierVideo;

        const formatFileSize = (bytes) => {
            if (!bytes) return '0 B';
            if (bytes < 1024) return bytes + ' B';
            if (bytes < 1048576) return (bytes / 1024).toFixed(1) + ' KB';
            return (bytes / 1048576).toFixed(1) + ' MB';
        };

        const renderFilesForm = () => {
            const host = document.getElementById('formFilesList');
            if (!host) return;
            host.innerHTML = '';
            dossierFiles.forEach((file, idx) => {
                const item = document.createElement('div');
                item.className = 'form-file-item';
                item.innerHTML = `
                    <div class="form-file-icon">${getFileIconSvg(file)}</div>
                    <div class="form-file-meta">
                        <strong>${escapeHtml(file.name)}</strong>
                        <span>${escapeHtml(file.mime || 'file')} · ${formatFileSize(file.size)}</span>
                    </div>
                    <button type="button" class="btn btn-ghost btn-ghost-danger">Remove</button>`;
                item.querySelector('button').onclick = () => {
                    dossierFiles.splice(idx, 1);
                    renderFilesForm();
                };
                host.appendChild(item);
            });
        };

        const renderDetailLinks = (links) => {
            if (!links || !links.length) return '';
            const items = links.filter(l => l.url).map(l => {
                const platform = detectLinkPlatform(l.url);
                const label = l.label || PLATFORM_LABELS[platform] || 'Link';
                const href = l.url.startsWith('http') || l.url.startsWith('mailto:') ? l.url : 'https://' + l.url;
                return `<a class="detail-link-item" href="${escapeHtml(href)}" target="_blank" rel="noopener">
                    <span class="detail-link-icon">${getSocialIconSvg(platform)}</span>
                    <span class="detail-link-text"><strong>${escapeHtml(label)}</strong><span>${escapeHtml(l.url)}</span></span>
                </a>`;
            }).join('');
            return items ? renderTerminalBlock('links.sys', 'Links & Social', `<div class="detail-links-grid">${items}</div>`, false) : '';
        };

        const renderDetailVideos = (videos) => {
            if (!videos || !videos.length) return '';
            const items = videos.filter(v => v.url).map(v => {
                const title = v.title || v.url;
                const href = v.url.startsWith('http') ? v.url : 'https://' + v.url;
                const platform = detectVideoPlatform(v.url);
                return `<div class="detail-video-item"><a href="${escapeHtml(href)}" target="_blank" rel="noopener">
                    <span class="detail-link-icon">${getSocialIconSvg(platform)}</span>
                    <span class="detail-link-text"><strong>${escapeHtml(title)}</strong><span>${escapeHtml(v.url)}</span></span>
                </a></div>`;
            }).join('');
            return items ? renderTerminalBlock('videos.sys', 'Videos', `<div class="detail-videos-grid">${items}</div>`, false) : '';
        };

        const renderDetailDbSource = (doc) => {
            const src = doc.dbSource;
            const fullRow = buildFullDbRow(doc);
            const fullRowKeys = Object.keys(fullRow);
            const mk = doc.matchKeys || {};
            if (!src && !fullRowKeys.length && !mk.emails?.length) return '';

            const unmapped = src?.unmapped || {};
            const unmappedKeys = Object.keys(unmapped);
            const row = src?.row || {};
            const rowKeys = Object.keys(row);
            const meta = [
                src?.formatLabel && `format: ${src.formatLabel}`,
                src?.fileName && `file: ${src.fileName}`,
                src?.table && `table: ${src.table}`,
                (src?.sources || []).length ? `sources: ${src.sources.map(s => s.table || s.fileName).join(', ')}` : null
            ].filter(Boolean).join(' · ');

            let body = '';
            if (meta) body += `<div class="db-query-meta">${escapeHtml(meta)}</div>`;

            if (src?.rawLine || row._rawLine || unmapped._rawLine) {
                const raw = src?.rawLine || row._rawLine || unmapped._rawLine;
                body += `<details open style="margin-bottom:10px"><summary style="cursor:pointer;font-size:9px;color:rgba(255,255,255,0.45);text-transform:uppercase;letter-spacing:0.5px;padding:4px 0">Original import line</summary><pre class="db-query-json">${escapeHtml(String(raw))}</pre></details>`;
            }

            if (mk.emails?.length || mk.phones?.length || mk.usernames?.length || mk.fbIds?.length) {
                body += '<div style="font-size:9px;color:rgba(255,255,255,0.4);margin:8px 0 6px;text-transform:uppercase;letter-spacing:0.5px">Identity keys</div>';
                body += '<table class="db-query-table">';
                (mk.emails || []).forEach(e => { body += `<tr><td>email</td><td>${escapeHtml(e)}</td></tr>`; });
                (mk.phones || []).forEach(p => { body += `<tr><td>phone</td><td>${escapeHtml(p)}</td></tr>`; });
                (mk.usernames || []).forEach(u => { body += `<tr><td>username</td><td>${escapeHtml(u)}</td></tr>`; });
                (mk.fbIds || []).forEach(id => { body += `<tr><td>facebook id</td><td>${escapeHtml(id)}</td></tr>`; });
                body += '</table>';
            }

            if (rowKeys.length) {
                body += '<div style="font-size:9px;color:rgba(255,255,255,0.4);margin:8px 0 6px;text-transform:uppercase;letter-spacing:0.5px">Imported row fields</div>';
                body += '<table class="db-query-table">';
                rowKeys.forEach(col => {
                    body += `<tr><td>${escapeHtml(col)}</td><td>${escapeHtml(String(row[col]))}</td></tr>`;
                });
                body += '</table>';
            }

            if (unmappedKeys.length) {
                body += '<div style="font-size:9px;color:rgba(255,255,255,0.4);margin:8px 0 6px;text-transform:uppercase;letter-spacing:0.5px">Unmapped fields</div>';
                body += '<table class="db-query-table">';
                unmappedKeys.forEach(col => {
                    if (col === '_rawLine' && (src?.rawLine || row._rawLine)) return;
                    body += `<tr><td>${escapeHtml(col)}</td><td>${escapeHtml(String(unmapped[col]))}</td></tr>`;
                });
                body += '</table>';
            }

            if (fullRowKeys.length) {
                body += `<details style="margin-top:10px"${src?.row ? '' : ' open'}><summary style="cursor:pointer;font-size:9px;color:rgba(255,255,255,0.45);text-transform:uppercase;letter-spacing:0.5px;padding:4px 0">Full database row query</summary><pre class="db-query-json">${escapeHtml(JSON.stringify(fullRow, null, 2))}</pre></details>`;
            }

            return renderTerminalBlock('query.db', 'Database Record', body || '<div class="sys-empty">// no source data</div>', true);
        };

        const renderDetailCustomFields = (fields) => {
            if (!fields || !fields.length) return '';
            const lines = fields.filter(f => f.title || f.value).map(f =>
                renderTermLine(f.title || 'field', (f.value !== undefined && f.value !== '') ? f.value : '(empty)')
            ).join('');
            return lines ? renderTerminalBlock('custom.dat', 'Custom Information', `<div class="sys-term-body">${lines}</div>`, false) : '';
        };

        const renderDetailFiles = (files) => {
            if (!files || !files.length) return '';
            const items = files.map((f) =>
                `<div class="detail-file-item">
                    <span class="detail-link-icon">${getFileIconSvg(f)}</span>
                    <a href="${escapeHtml(f.data)}" download="${escapeHtml(f.name)}">${escapeHtml(f.name)}</a>
                    <span class="sys-val-muted">${formatFileSize(f.size)}</span>
                </div>`
            ).join('');
            return renderTerminalBlock('files.dir', 'File Attachments', `<div class="detail-files-list">${items}</div>`, false);
        };

        const getPersonaClassIconSvg = (type = 'person') => {
            const icons = {
                person: `<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round"><circle cx="16" cy="10.5" r="4.5"/><path d="M8.5 26c0-4.1 3.4-7.5 7.5-7.5s7.5 3.4 7.5 7.5"/><line x1="16" y1="3" x2="16" y2="5" opacity="0.35"/><line x1="16" y1="27" x2="16" y2="29" opacity="0.35"/></svg>`,
                business: `<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round"><rect x="8" y="7" width="16" height="22" rx="0.5"/><line x1="8" y1="13" x2="24" y2="13"/><line x1="8" y1="19" x2="24" y2="19"/><rect x="13" y="23" width="6" height="6"/><line x1="12" y1="10" x2="12.01" y2="10" stroke-width="2"/><line x1="16" y1="10" x2="16.01" y2="10" stroke-width="2"/><line x1="20" y1="10" x2="20.01" y2="10" stroke-width="2"/></svg>`,
                ai: `<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round"><ellipse cx="16" cy="16" rx="11" ry="6.5"/><circle cx="16" cy="16" r="3.5" fill="currentColor" fill-opacity="0.2"/><circle cx="16" cy="16" r="1.4" fill="currentColor"/><path d="M5 16h3M24 16h3" opacity="0.45"/><path d="M16 5v3M16 24v3" opacity="0.45"/></svg>`,
                organization: `<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round"><circle cx="16" cy="7" r="3"/><circle cx="7" cy="25" r="3"/><circle cx="25" cy="25" r="3"/><line x1="16" y1="10" x2="7" y2="22"/><line x1="16" y1="10" x2="25" y2="22"/><line x1="10" y1="25" x2="22" y2="25"/></svg>`,
                project: `<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round"><rect x="6" y="6" width="20" height="20" rx="1"/><line x1="6" y1="12" x2="26" y2="12"/><line x1="12" y1="6" x2="12" y2="26"/><line x1="20" y1="12" x2="20" y2="26"/><circle cx="9" cy="9" r="1" fill="currentColor"/></svg>`
            };
            return icons[type] || icons.person;
        };

        const getBlueprintIconLayer = (type) => {
            if (type === 'ai') {
                return `
                <ellipse cx="100" cy="100" rx="54" ry="34" fill="none" stroke="rgba(255,255,255,0.35)" stroke-width="1.2"/>
                <circle cx="100" cy="100" r="20" fill="rgba(255,255,255,0.06)" stroke="rgba(255,255,255,0.5)" stroke-width="1.5"/>
                <circle cx="100" cy="100" r="8" fill="rgba(255,255,255,0.55)"/>
                <path d="M46 100 Q100 68 154 100 Q100 132 46 100" fill="none" stroke="rgba(255,255,255,0.25)" stroke-width="1"/>`;
            }
            if (type === 'business') {
                return `
                <rect x="58" y="52" width="84" height="96" fill="none" stroke="rgba(255,255,255,0.4)" stroke-width="1.2"/>
                <line x1="58" y1="72" x2="142" y2="72" stroke="rgba(255,255,255,0.2)"/>
                <line x1="58" y1="92" x2="142" y2="92" stroke="rgba(255,255,255,0.2)"/>
                <line x1="58" y1="112" x2="142" y2="112" stroke="rgba(255,255,255,0.2)"/>
                <line x1="58" y1="132" x2="142" y2="132" stroke="rgba(255,255,255,0.2)"/>
                <rect x="86" y="148" width="28" height="40" fill="none" stroke="rgba(255,255,255,0.3)"/>`;
            }
            if (type === 'organization') {
                return `
                <rect x="48" y="58" width="44" height="78" fill="none" stroke="rgba(255,255,255,0.35)" stroke-width="1.2"/>
                <rect x="78" y="44" width="44" height="92" fill="none" stroke="rgba(255,255,255,0.45)" stroke-width="1.2"/>
                <rect x="108" y="68" width="44" height="68" fill="none" stroke="rgba(255,255,255,0.35)" stroke-width="1.2"/>
                <line x1="48" y1="78" x2="92" y2="78" stroke="rgba(255,255,255,0.18)"/>
                <line x1="78" y1="64" x2="122" y2="64" stroke="rgba(255,255,255,0.18)"/>
                <line x1="108" y1="88" x2="152" y2="88" stroke="rgba(255,255,255,0.18)"/>
                <rect x="88" y="148" width="24" height="36" fill="none" stroke="rgba(255,255,255,0.28)"/>`;
            }
            if (type === 'project') {
                return `
                <polygon points="100,46 152,74 152,138 100,166 48,138 48,74" fill="none" stroke="rgba(255,255,255,0.4)" stroke-width="1.2"/>
                <polygon points="100,62 136,82 136,130 100,150 64,130 64,82" fill="none" stroke="rgba(255,255,255,0.22)" stroke-width="0.8" stroke-dasharray="3,3"/>
                <circle cx="100" cy="106" r="14" fill="rgba(255,255,255,0.06)" stroke="rgba(255,255,255,0.45)" stroke-width="1.2"/>
                <line x1="100" y1="92" x2="100" y2="120" stroke="rgba(255,255,255,0.35)" stroke-width="1"/>
                <line x1="86" y1="106" x2="114" y2="106" stroke="rgba(255,255,255,0.35)" stroke-width="1"/>`;
            }
            return `
                <circle cx="100" cy="74" r="22" fill="none" stroke="rgba(255,255,255,0.45)" stroke-width="1.5"/>
                <circle cx="100" cy="74" r="34" fill="none" stroke="rgba(255,255,255,0.15)" stroke-dasharray="3,4"/>
                <path d="M58 176 C58 140, 76 124, 100 124 C124 124, 142 140, 142 176" fill="none" stroke="rgba(255,255,255,0.4)" stroke-width="1.5"/>
                <line x1="100" y1="40" x2="100" y2="184" stroke="rgba(255,255,255,0.12)" stroke-width="0.5"/>
                <line x1="40" y1="106" x2="160" y2="106" stroke="rgba(255,255,255,0.12)" stroke-width="0.5"/>
                <line x1="100" y1="74" x2="128" y2="56" stroke="rgba(255,255,255,0.25)" stroke-width="0.8"/>
                <text x="130" y="54" fill="rgba(255,255,255,0.35)" font-size="5" font-family="monospace">A1</text>`;
        };

        const getBlueprintSvg = (type = 'person', { compact = false, plain = false } = {}) => {
            const uid = `bp_${++blueprintSvgIdCounter}`;
            const labels = {
                person: 'HUMAN SUBJECT',
                business: 'ENTITY BLUEPRINT',
                ai: 'AI SYSTEM MAP',
                organization: 'ORG STRUCTURE',
                project: 'PROJECT SCHEMATIC'
            };
            const stamp = labels[type] || 'UNRESOLVED SUBJECT';
            const viewBox = compact ? '0 0 200 200' : '0 0 200 260';
            const frameH = compact ? 184 : 244;
            const innerH = compact ? 172 : 232;
            const canvasH = compact ? 200 : 260;
            const iconLayer = compact
                ? getBlueprintIconLayer(type)
                : (type === 'ai' ? `
                <ellipse cx="100" cy="118" rx="52" ry="32" fill="none" stroke="rgba(255,255,255,0.35)" stroke-width="1.2"/>
                <circle cx="100" cy="118" r="18" fill="rgba(255,255,255,0.06)" stroke="rgba(255,255,255,0.5)" stroke-width="1.5"/>
                <circle cx="100" cy="118" r="7" fill="rgba(255,255,255,0.55)"/>
                <path d="M48 118 Q100 88 152 118 Q100 148 48 118" fill="none" stroke="rgba(255,255,255,0.25)" stroke-width="1"/>
                ` : type === 'business' ? `
                <rect x="62" y="72" width="76" height="90" fill="none" stroke="rgba(255,255,255,0.4)" stroke-width="1.2"/>
                <line x1="62" y1="92" x2="138" y2="92" stroke="rgba(255,255,255,0.2)"/>
                <line x1="62" y1="112" x2="138" y2="112" stroke="rgba(255,255,255,0.2)"/>
                <line x1="62" y1="132" x2="138" y2="132" stroke="rgba(255,255,255,0.2)"/>
                <rect x="88" y="162" width="24" height="36" fill="none" stroke="rgba(255,255,255,0.3)"/>
                ` : type === 'organization' ? `
                <rect x="52" y="78" width="40" height="72" fill="none" stroke="rgba(255,255,255,0.35)" stroke-width="1.2"/>
                <rect x="80" y="64" width="40" height="86" fill="none" stroke="rgba(255,255,255,0.45)" stroke-width="1.2"/>
                <rect x="108" y="88" width="40" height="62" fill="none" stroke="rgba(255,255,255,0.35)" stroke-width="1.2"/>
                <rect x="88" y="162" width="24" height="36" fill="none" stroke="rgba(255,255,255,0.28)"/>
                ` : type === 'project' ? `
                <polygon points="100,68 148,96 148,160 100,188 52,160 52,96" fill="none" stroke="rgba(255,255,255,0.4)" stroke-width="1.2"/>
                <circle cx="100" cy="128" r="16" fill="rgba(255,255,255,0.06)" stroke="rgba(255,255,255,0.45)" stroke-width="1.2"/>
                <line x1="100" y1="112" x2="100" y2="144" stroke="rgba(255,255,255,0.35)" stroke-width="1"/>
                <line x1="84" y1="128" x2="116" y2="128" stroke="rgba(255,255,255,0.35)" stroke-width="1"/>
                ` : `
                <circle cx="100" cy="88" r="22" fill="none" stroke="rgba(255,255,255,0.45)" stroke-width="1.5"/>
                <circle cx="100" cy="88" r="34" fill="none" stroke="rgba(255,255,255,0.15)" stroke-dasharray="3,4"/>
                <path d="M58 198 C58 158, 76 142, 100 142 C124 142, 142 158, 142 198" fill="none" stroke="rgba(255,255,255,0.4)" stroke-width="1.5"/>
                <line x1="100" y1="54" x2="100" y2="210" stroke="rgba(255,255,255,0.12)" stroke-width="0.5"/>
                <line x1="40" y1="118" x2="160" y2="118" stroke="rgba(255,255,255,0.12)" stroke-width="0.5"/>
                <line x1="100" y1="88" x2="130" y2="68" stroke="rgba(255,255,255,0.25)" stroke-width="0.8"/>
                <text x="132" y="66" fill="rgba(255,255,255,0.35)" font-size="5" font-family="monospace">A1</text>
                `);

            const labelBlock = compact ? '' : `
                <text x="16" y="26" fill="rgba(255,255,255,0.45)" font-size="6" font-family="monospace" letter-spacing="1">REF: ???-UNK</text>
                <text x="16" y="248" fill="rgba(255,255,255,0.5)" font-size="6" font-family="monospace" letter-spacing="1.5">${stamp}</text>
                <text x="184" y="248" fill="rgba(255,255,255,0.35)" font-size="5" font-family="monospace" text-anchor="end">SCALE 1:1</text>
                <rect x="0" y="0" width="200" height="40" fill="url(#${uid}Glow)"/>`;

            const defsBlock = (compact && plain) ? '' : `
                <defs>
                    <pattern id="${uid}Grid" width="10" height="10" patternUnits="userSpaceOnUse">
                        <path d="M 10 0 L 0 0 0 10" fill="none" stroke="rgba(255,255,255,0.07)" stroke-width="0.5"/>
                    </pattern>
                    <linearGradient id="${uid}Glow" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stop-color="rgba(255,255,255,0.12)"/>
                        <stop offset="100%" stop-color="rgba(255,255,255,0)"/>
                    </linearGradient>
                </defs>`;
            const bgFill = (compact && plain)
                ? 'rgba(255,255,255,0.03)'
                : `url(#${uid}Grid)`;

            return `<svg class="blueprint-svg" viewBox="${viewBox}" preserveAspectRatio="xMidYMid meet" xmlns="http://www.w3.org/2000/svg">
                ${defsBlock}
                <rect width="200" height="${canvasH}" fill="${bgFill}"/>
                <rect x="8" y="8" width="184" height="${frameH}" fill="none" stroke="rgba(255,255,255,0.25)" stroke-width="1"/>
                <rect x="14" y="14" width="172" height="${innerH}" fill="none" stroke="rgba(255,255,255,0.12)" stroke-width="0.5" stroke-dasharray="4,3"/>
                ${iconLayer}
                ${labelBlock}
            </svg>`;
        };

        const getCompactBlueprintHtml = (type = 'person') => {
            const key = type || 'person';
            if (!compactBlueprintCache[key]) {
                compactBlueprintCache[key] = getBlueprintSvg(key, { compact: true, plain: true });
            }
            return compactBlueprintCache[key];
        };

        window.setSortMode = (mode) => {
            currentSortMode = mode;
            document.querySelectorAll('.sort-controls-box .icon-btn').forEach(btn => {
                if (btn.dataset.sort === mode) btn.classList.add('active');
                else btn.classList.remove('active');
            });
            gridPage = 1;
            renderGrid();
        };

        const setTypeFilter = (type) => {
            activeTypeFilter = type;
            gridPage = 1;
            renderFilterBar();
            renderGrid();
        };

        const setTagFilter = (tag) => {
            activeTagFilter = tag;
            gridPage = 1;
            renderFilterBar();
            renderGrid();
        };

        const setCountryFilter = (country) => {
            activeCountryFilter = country;
            gridPage = 1;
            renderFilterBar();
            renderGrid();
        };

        window.toggleFilterSection = (key) => {
            filterSectionsOpen[key] = !filterSectionsOpen[key];
            const section = document.querySelector(`.filter-section[data-filter="${key}"]`);
            if (!section) return;
            section.classList.toggle('open', filterSectionsOpen[key]);
            const btn = section.querySelector('.filter-section-toggle');
            if (btn) {
                btn.setAttribute('aria-expanded', filterSectionsOpen[key] ? 'true' : 'false');
                const hint = btn.querySelector('.filter-expand-hint');
                if (hint) hint.textContent = filterSectionsOpen[key] ? 'Collapse' : 'Expand';
            }
            if (profileStoreMode && filterSectionsOpen[key] && (key === 'tags' || key === 'country')) {
                ensureFilterIndexLazy();
            }
            renderFilterBar();
        };

        window.toggleFiltersBar = () => {
            filtersBarOpen = !filtersBarOpen;
            syncFiltersBarUi();
        };

        const syncFiltersBarUi = () => {
            const bar = document.getElementById('filterBar');
            const btn = document.getElementById('docsFiltersToggle');
            bar?.classList.toggle('open', filtersBarOpen);
            btn?.setAttribute('aria-expanded', filtersBarOpen ? 'true' : 'false');
        };

        const updateFiltersToggleBadge = () => {
            const badge = document.getElementById('docsFiltersBadge');
            if (!badge) return;
            const activeCount = [
                activeTypeFilter !== 'all',
                activeTagFilter !== 'all',
                activeCountryFilter !== 'all'
            ].filter(Boolean).length;
            badge.textContent = activeCount ? String(activeCount) : '';
            badge.classList.toggle('hidden', !activeCount);
            badge.setAttribute('aria-hidden', activeCount ? 'false' : 'true');
        };

        const normalizeCountryToken = (val) => {
            const s = String(val || '').trim();
            if (!s) return '';
            if (s.includes('_')) {
                const part = s.split('_').pop().trim();
                if (/^[a-z]{2}$/i.test(part)) return part.toUpperCase();
            }
            if (/^[a-z]{2}$/i.test(s)) return s.toUpperCase();
            if (s.includes(',')) {
                const last = s.split(',').pop().trim();
                if (last.length <= 3 && /^[a-z]+$/i.test(last)) return last.toUpperCase();
                return last.slice(0, 32);
            }
            return s.length > 32 ? s.slice(0, 32) : s;
        };

        const extractCountryFromDossier = (doc) => {
            if (doc.nationality?.trim()) return normalizeCountryToken(doc.nationality);

            for (const f of doc.customFields || []) {
                const t = String(f.title || '').toLowerCase();
                const v = String(f.value || '').trim();
                if (!v) continue;
                if (/country|nation|nationality/.test(t)) return normalizeCountryToken(v);
                if (/^locale$/i.test(t) || t === 'locale') return normalizeCountryToken(v);
            }

            if (doc.location?.trim()) {
                const loc = doc.location.trim();
                const parts = loc.split(',').map(p => p.trim()).filter(Boolean);
                if (parts.length > 1) return normalizeCountryToken(parts[parts.length - 1]);
                return normalizeCountryToken(loc);
            }

            const scanObj = (obj) => {
                if (!obj || typeof obj !== 'object') return '';
                for (const [k, v] of Object.entries(obj)) {
                    if (v == null || v === '') continue;
                    if (/country|nation|nationality|locale|hometown|current_?city|region/i.test(k)) {
                        return normalizeCountryToken(v);
                    }
                }
                return '';
            };

            const fromUnmapped = scanObj(doc.dbSource?.unmapped);
            if (fromUnmapped) return fromUnmapped;
            return scanObj(doc.dbSource?.row);
        };

        const getCountryLabel = (token) => {
            const key = String(token || '').toUpperCase();
            return COUNTRY_LABELS[key] || token;
        };

        const clearSortedListCache = () => {
            sortedListCache = { sortKey: '', list: null, indices: null, promise: null };
        };

        const getArchiveCount = () => {
            if (archiveSyncProgress.active && archiveSyncProgress.phase === 'migration') {
                return Math.max(archiveSyncProgress.loaded, 1);
            }
            if (importState.running && archiveSyncProgress.active && archiveSyncProgress.phase === 'import') {
                return Math.max(archiveSyncProgress.loaded, archiveProfileCount, dossiers.length, 1);
            }
            return profileStoreMode ? archiveProfileCount : dossiers.length;
        };

        const getArchiveSyncPercent = () => {
            const { loaded, total } = archiveSyncProgress;
            if (!total || total <= 0) return loaded > 0 ? 100 : 0;
            return Math.min(100, Math.max(0, Math.round((loaded / total) * 100)));
        };

        const setArchiveSyncProgress = (loaded, total, phase = 'migration', done = false) => {
            const safeTotal = Math.max(total || 0, loaded || 0);
            const active = !done && safeTotal > 0 && loaded < safeTotal;
            archiveSyncProgress = { active, loaded: loaded || 0, total: safeTotal, phase: done ? 'idle' : phase };
            archiveLoadState.loading = active;
            archiveLoadState.loaded = loaded || 0;
            archiveLoadState.total = safeTotal;
            if (phase === 'migration') {
                if (active) archiveProfileCount = loaded || 0;
                else if (done) archiveProfileCount = loaded || safeTotal;
            }
            renderArchiveSyncProgressBar();
        };

        const renderArchiveSyncProgressBar = () => {
            const wrap = document.getElementById('docsArchiveProgress');
            const fill = document.getElementById('docsArchiveProgressFill');
            const label = document.getElementById('docsArchiveProgressLabel');
            if (!wrap || !fill || !label) return;

            let loaded = archiveSyncProgress.loaded;
            let total = archiveSyncProgress.total;
            let phase = archiveSyncProgress.phase;
            let active = archiveSyncProgress.active;

            if (importState.running) {
                const importLoaded = (importState.recordsCreated || 0) + (importState.recordsMerged || 0);
                const importTotal = importState.pipelineMeta?.rowsTotal
                    || importState.recordsFound
                    || archiveProfileCount
                    || total;
                if (importTotal > 0) {
                    loaded = Math.max(loaded, importLoaded);
                    total = Math.max(total, importTotal);
                    phase = 'import';
                    active = importLoaded < importTotal;
                }
            }

            if (!importState.running) {
                wrap.classList.add('hidden');
                return;
            }

            const pct = total > 0 ? Math.min(100, Math.round((loaded / total) * 100)) : 0;
            wrap.classList.remove('hidden');

            // Indeterminate visual when total is unknown
            if (!total || total <= 0) {
                ensureArchiveProgressStyles();
                fill.classList.add('indeterminate');
                fill.style.width = '40%';
            } else {
                fill.classList.remove('indeterminate');
                fill.style.width = `${pct}%`;
            }

            const phaseLabel = phase === 'import' ? 'Importing profiles' : (phase === 'search' ? 'Searching archive' : 'Loading profiles into site');
            if (total && total > 0) {
                label.textContent = `${phaseLabel}: ${loaded.toLocaleString()} / ${total.toLocaleString()} (${pct}%)`;
            } else {
                label.textContent = `${phaseLabel}: ${loaded.toLocaleString()} profiles scanned…`;
            }
        };

        const ensureArchiveProgressStyles = () => {
            if (document.getElementById('deus-archive-progress-styles')) return;
            const s = document.createElement('style');
            s.id = 'deus-archive-progress-styles';
            s.textContent = `\n@keyframes deus-archive-move { from { background-position: 0% 50%; } to { background-position: 100% 50%; } }\n.docs-archive-progress-fill.indeterminate { background: linear-gradient(90deg, rgba(255,255,255,0.06) 0%, rgba(255,255,255,0.18) 50%, rgba(255,255,255,0.06) 100%); background-size: 200% 100%; animation: deus-archive-move 1.4s linear infinite; }\n`;
            document.head.appendChild(s);
        };

        const refreshImportArchiveSyncProgress = () => {
            if (!importState.running) return;
            const loaded = (importState.recordsCreated || 0) + (importState.recordsMerged || 0);
            const total = importState.pipelineMeta?.rowsTotal || importState.recordsFound || archiveProfileCount;
            if (total > 0) setArchiveSyncProgress(loaded, total, 'import', loaded >= total);
            renderArchiveSyncProgressBar();
        };

        const cacheProfileWorking = (doc) => {
            if (!doc?.id) return;
            profileWorkingSet.set(doc.id, doc);
            if (profileWorkingSet.size > PROFILE_WORKING_SET_MAX) {
                const first = profileWorkingSet.keys().next().value;
                profileWorkingSet.delete(first);
            }
        };

        const resolveProfileSync = (id) => {
            if (!id) return null;
            const local = dossiers.find(d => d.id === id);
            if (local) return local;
            if (profileWorkingSet.has(id)) return profileWorkingSet.get(id);
            return null;
        };

        const fetchProfileById = async (id) => {
            const cached = resolveProfileSync(id);
            if (cached) return cached;
            if (!profileStoreMode || typeof DeusProfileStore === 'undefined') return null;
            const doc = await DeusProfileStore.get(id);
            if (doc) {
                cacheProfileWorking(migrateDossier(doc));
                return migrateDossier(doc);
            }
            return null;
        };

        const fetchProfilesByIds = async (ids) => {
            if (!ids?.length) return [];
            const out = [];
            const missing = [];
            ids.forEach(id => {
                const hit = resolveProfileSync(id);
                if (hit) out.push(hit);
                else missing.push(id);
            });
            if (missing.length && profileStoreMode && typeof DeusProfileStore !== 'undefined') {
                const loaded = await DeusProfileStore.getMany(missing);
                loaded.forEach(d => {
                    const m = migrateDossier(d);
                    cacheProfileWorking(m);
                    out.push(m);
                });
            }
            const order = new Map(ids.map((id, i) => [id, i]));
            out.sort((a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0));
            return out;
        };

        let profileStorePending = [];
        const getProfileStoreFlushThreshold = () => {
            const expected = importState.pipelineMeta?.rowsTotal || importState.recordsFound || 0;
            if (expected > 1000000 || archiveProfileCount > 1000000) return 1200;
            if (expected > 500000 || archiveProfileCount > 500000) return 1000;
            if (expected > 100000 || archiveProfileCount > 100000) return 800;
            if (importState.running) return 600;
            return 400;
        };
        const flushProfileStorePending = async (force = false) => {
            if (!profileStoreMode || typeof DeusProfileStore === 'undefined' || !profileStorePending.length) return;
            const threshold = getProfileStoreFlushThreshold();
            if (!force && profileStorePending.length < threshold) return;
            const batch = profileStorePending.splice(0, profileStorePending.length);
            await DeusProfileStore.putBatch(batch, { setCount: archiveProfileCount });
        };

        const promoteArchiveToProfileStore = async () => {
            if (profileStoreMode || typeof DeusProfileStore === 'undefined') return;
            try {
                await DeusProfileStore.openDb();
            } catch (e) {
                console.error('Failed to open Profile Store:', e);
                alert('Your browser database is locked and timed out. Please fully close all tabs and restart your browser to unblock it.');
                throw e;
            }
            const imported = dossiers.filter(d => !d.isDefault && d.id !== DEUS_PERSONA_ID);
            profileStoreMode = true;
            archiveProfileCount = imported.length;
            dossiers = [];
            profileWorkingSet.clear();
            profileStorePending = [];
            if (imported.length) {
                for (let i = 0; i < imported.length; i += 500) {
                    const batch = imported.slice(i, i + 500).map(compactDossierForStorage);
                    await DeusProfileStore.putBatch(batch, { setCount: archiveProfileCount });
                    if (i % 2500 === 0) await yieldToMainThread();
                }
            }
            await DeusProfileStore.setMeta({ version: 3, count: archiveProfileCount, migrated: true, updatedAt: Date.now() });
            invalidateListCaches();
        };

        const ensureProfileStoreForImport = async (file, pipeline) => {
            if (profileStoreMode) return;
            if (typeof DeusProfileStore !== 'undefined') {
                await promoteArchiveToProfileStore();
            }
        };

        const persistProfileRecord = async (doc, { isNew = false } = {}) => {
            cacheProfileWorking(migrateDossier(doc));
            if (profileStoreMode && typeof DeusProfileStore !== 'undefined') {
                if (isNew) archiveProfileCount++;
                profileStorePending.push(compactDossierForStorage(doc));
                await flushProfileStorePending(true);
                await DeusProfileStore.setMeta({ version: 3, count: archiveProfileCount, updatedAt: Date.now() });
                return;
            }
            const idx = dossiers.findIndex(d => d.id === doc.id);
            if (idx !== -1) {
                delete dossiers[idx]._meta;
                dossiers[idx] = doc;
            } else {
                dossiers.push(doc);
            }
        };

        const removeProfileRecord = async (id) => {
            if (profileStoreMode && typeof DeusProfileStore !== 'undefined') {
                await DeusProfileStore.remove(id);
                profileWorkingSet.delete(id);
                archiveProfileCount = Math.max(0, archiveProfileCount - 1);
                await DeusProfileStore.setMeta({ version: 3, count: archiveProfileCount, updatedAt: Date.now() });
                return;
            }
            dossiers = dossiers.filter(d => d.id !== id);
        };

        const bumpFilteredList = () => {
            filteredCache = { key: '', indices: null, idList: null, usesProfileIds: false, searchQuery: '', filterSig: '' };
            filteredListPromise = null;
            filteredListPromiseKey = '';
            clearSortedListCache();
        };

        const invalidateListCaches = () => {
            bumpFilteredList();
            filterIndexCache = null;
            filterIndexPromise = null;
        };

        const invalidateDossierCaches = () => {
            invalidateListCaches();
            metaBuildPromise = null;
            dossiers.forEach(d => { if (d._meta) delete d._meta; });
            gridRenderGen++;
        };

        const getSortedListCacheKey = () => `${currentSortMode}\0${getArchiveCount()}`;

        const normalizeSearchQuery = (raw) => String(raw || '').toLowerCase().trim().replace(/\s+/g, ' ');

        const normalizeSearchDigits = (raw) => String(raw || '').replace(/\D/g, '');

        const getSearchTokens = (raw) => {
            const q = normalizeSearchQuery(raw);
            return q ? q.split(' ').filter(Boolean) : [];
        };

        const syncSearchQueryFromInput = () => {
            const el = document.getElementById('globalSearchInput');
            if (el && el.value !== searchQuery) searchQuery = el.value;
            return searchQuery;
        };

        const getActiveSearchQuery = () => normalizeSearchQuery(syncSearchQueryFromInput());

        /** IndexedDB archives: profiles stay hidden until the user searches. */
        const requiresSearchToBrowse = () => {
            if (profileStoreMode && getArchiveCount() > 0) return true;
            return Math.max(getArchiveCount(), archiveProfileCount || 0) >= PROFILE_STORE_THRESHOLD;
        };

        const getMinSearchQueryLength = () => {
            const count = Math.max(getArchiveCount(), archiveProfileCount || 0);
            if (count > 2000000) return Math.max(MIN_SEARCH_QUERY_LENGTH, 3);
            if (count > 500000) return MIN_SEARCH_QUERY_LENGTH;
            return requiresSearchToBrowse() ? MIN_SEARCH_QUERY_LENGTH : 1;
        };

        const hasActiveSearchQuery = () => {
            const q = getActiveSearchQuery();
            return q.length >= getMinSearchQueryLength();
        };

        const isBrowseWithoutSearch = () => {
            return requiresSearchToBrowse() && !hasActiveSearchQuery()
                && activeTypeFilter === 'all' && activeTagFilter === 'all' && activeCountryFilter === 'all';
        };

        const shouldShowArchiveSummary = () => {
            if (hasActiveSearchQuery()) return false;
            const q = getActiveSearchQuery();
            if (q && q.length < getMinSearchQueryLength()) return true;
            if (activeTypeFilter !== 'all' || activeTagFilter !== 'all' || activeCountryFilter !== 'all') return false;
            return isBrowseWithoutSearch() || getArchiveCount() === 0;
        };

        const updateSearchInputPlaceholder = () => {
            const el = document.getElementById('globalSearchInput');
            if (!el) return;
            const n = getArchiveCount();
            if (requiresSearchToBrowse() && n > 0) {
                el.placeholder = `Search ${n.toLocaleString()} profiles (min ${getMinSearchQueryLength()} chars)…`;
            } else {
                el.placeholder = 'Search dossiers…';
            }
        };

        const isNoArchiveFilters = () => {
            const q = getActiveSearchQuery();
            return activeTypeFilter === 'all' && activeTagFilter === 'all' && activeCountryFilter === 'all' && !q;
        };

        const warmSortedListAsync = () => {
            const sortKey = getSortedListCacheKey();
            if (sortedListCache.sortKey === sortKey && sortedListCache.indices) {
                return Promise.resolve(sortedListCache.indices);
            }
            if (sortedListCache.promise?.sortKey === sortKey) {
                return sortedListCache.promise.promise;
            }
            const promise = (async () => {
                const n = dossiers.length;
                if (!n) {
                    sortedListCache = { sortKey, list: null, indices: new Uint32Array(0), promise: null };
                    return sortedListCache.indices;
                }

                const indices = new Uint32Array(n);
                for (let i = 0; i < n; i++) indices[i] = i;

                if (currentSortMode === 'az' || currentSortMode === 'za') {
                    const names = new Array(n);
                    for (let i = 0; i < n; i += SORT_KEY_CHUNK) {
                        const end = Math.min(i + SORT_KEY_CHUNK, n);
                        for (let j = i; j < end; j++) names[j] = (dossiers[j].name || '').toLowerCase();
                        await yieldToMainThread();
                    }
                    indices.sort((a, b) => names[a].localeCompare(names[b]));
                    if (currentSortMode === 'za') indices.reverse();
                } else {
                    const times = new Float64Array(n);
                    for (let i = 0; i < n; i += SORT_KEY_CHUNK) {
                        const end = Math.min(i + SORT_KEY_CHUNK, n);
                        for (let j = i; j < end; j++) times[j] = dossiers[j].createdAt || 0;
                        await yieldToMainThread();
                    }
                    indices.sort((a, b) => times[b] - times[a]);
                    if (currentSortMode === 'oldest') indices.reverse();
                }

                sortedListCache = { sortKey, list: null, indices, promise: null };
                return indices;
            })();
            sortedListCache.promise = { sortKey, promise };
            return promise;
        };

        const getArchivePage = (startIndex, pageSize) => {
            const q = getActiveSearchQuery();
            if (isBrowseWithoutSearch()) {
                return { items: [], total: 0, sortPending: false, filterPending: false, searchRequired: true };
            }
            const noFilters = isNoArchiveFilters();

            if (noFilters) {
                if (archiveLoadState.previewMode) {
                    const list = dossiers.slice();
                    sortDossierList(list);
                    return {
                        items: list.slice(startIndex, startIndex + pageSize),
                        total: archiveLoadState.total || list.length,
                        sortPending: true
                    };
                }
                const sortKey = getSortedListCacheKey();
                if (sortedListCache.sortKey === sortKey && sortedListCache.indices) {
                    const idx = sortedListCache.indices;
                    const items = [];
                    const end = Math.min(startIndex + pageSize, idx.length);
                    for (let i = startIndex; i < end; i++) items.push(dossiers[idx[i]]);
                    return { items, total: dossiers.length, sortPending: false };
                }
                if (dossiers.length > SORT_ASYNC_THRESHOLD) {
                    if (!sortedListCache.promise) warmSortedListAsync();
                    return {
                        items: dossiers.slice(startIndex, startIndex + pageSize),
                        total: dossiers.length,
                        sortPending: true
                    };
                }
                const list = dossiers.slice();
                sortDossierList(list);
                sortedListCache = { sortKey, list, indices: null, promise: null };
                return {
                    items: list.slice(startIndex, startIndex + pageSize),
                    total: list.length,
                    sortPending: false
                };
            }

            const cacheKey = getFilterCacheKey();
            let indices = null;
            if (filteredCache.key === cacheKey && (filteredCache.indices || filteredCache.idList)) {
                if (filteredCache.idList) {
                    const total = filteredCache.idList.length;
                    return { items: [], total, sortPending: false, filterPending: false, needsAsyncFetch: true, pageIds: filteredCache.idList.slice(startIndex, startIndex + pageSize) };
                }
                indices = filteredCache.indices;
            } else {
                indices = tryNarrowFilteredIndices(q, cacheKey);
                if (!indices) {
                    if (getArchiveCount() > SORT_ASYNC_THRESHOLD) {
                        buildFilteredListAsync(cacheKey);
                        const partialIds = filteredCache.key === cacheKey && filteredCache.idList ? filteredCache.idList : null;
                        const partial = filteredCache.key === cacheKey && filteredCache.indices ? filteredCache.indices : null;
                        const partialTotal = partialIds ? partialIds.length : (partial ? partial.length : 0);
                        if (partialTotal > 0) {
                            const end = Math.min(startIndex + pageSize, partialTotal);
                            const items = [];
                            if (partialIds) {
                                for (let i = startIndex; i < end; i++) {
                                    const doc = resolveProfileSync(partialIds[i]);
                                    if (doc) items.push(doc);
                                }
                            } else {
                                for (let i = startIndex; i < end; i++) items.push(dossiers[partial[i]]);
                            }
                            return {
                                items,
                                total: partialTotal,
                                sortPending: false,
                                filterPending: !!filteredListPromise
                            };
                        }
                        return {
                            items: [],
                            total: 0,
                            sortPending: false,
                            filterPending: true
                        };
                    }
                    indices = buildFilteredIndicesSync(q);
                    saveFilteredCache(cacheKey, indices, q);
                }
            }
            const total = indices.length;
            const items = [];
            const end = Math.min(startIndex + pageSize, total);
            for (let i = startIndex; i < end; i++) items.push(dossiers[indices[i]]);
            return {
                items,
                total,
                sortPending: false,
                filterPending: false
            };
        };

        const updateGridLoadHint = (message) => {
            const el = document.getElementById('gridLoadHint');
            if (el) el.textContent = message;
            const info = document.getElementById('docsPageInfo');
            if (info && docsView === 'grid') info.textContent = message;
        };

        /** Drive the search-progress bar beneath the search input. */
        const renderSearchProgress = (scanned, total, matchCount, done = false) => {
            // Intentionally empty. Progress bar was removed per request.
        };

        const shouldUsePaginationOnlyGridUpdate = () => {
            if (docsView !== 'grid' || !archiveGridPainted) return false;
            if (!isNoArchiveFilters()) return false;
            if (profileStoreMode) return importState.running;
            if (archiveLoadState.loading) return true;
            if (importState.running) return true;
            return false;
        };

        const updateGridPaginationOnly = () => {
            if (docsView !== 'grid') return;
            const startIndex = (gridPage - 1) * docsPageSize;
            const { total, sortPending } = getArchivePage(startIndex, docsPageSize);
            const totalPages = Math.max(1, Math.ceil(total / docsPageSize));
            if (gridPage > totalPages) gridPage = totalPages;
            const pageStart = (gridPage - 1) * docsPageSize;
            renderPagination(total, totalPages, pageStart, sortPending);
            const loadHint = document.getElementById('gridLoadHint');
            if (loadHint && archiveLoadState.loading && archiveLoadState.total > archiveLoadState.loaded) {
                loadHint.textContent = archiveLoadState.previewMode
                    ? `Latest imports preview · loading ${archiveLoadState.loaded.toLocaleString()} / ${archiveLoadState.total.toLocaleString()}…`
                    : `Showing loaded profiles · ${archiveLoadState.loaded.toLocaleString()} / ${archiveLoadState.total.toLocaleString()}…`;
            }
        };

        const schedulePaginationOnlyUpdate = () => {
            if (paginationUpdateRaf) cancelAnimationFrame(paginationUpdateRaf);
            paginationUpdateRaf = requestAnimationFrame(() => {
                paginationUpdateRaf = 0;
                updateGridPaginationOnly();
            });
        };

        const scheduleRenderGrid = (opts = {}) => {
            const force = !!opts.force;
            if (!force && shouldUsePaginationOnlyGridUpdate()) {
                schedulePaginationOnlyUpdate();
                return;
            }
            if (renderGridRaf) cancelAnimationFrame(renderGridRaf);
            renderGridRaf = requestAnimationFrame(() => {
                renderGridRaf = 0;
                renderGrid(opts);
            });
        };

        const paintGridShell = (message = 'Loading page…') => {
            dossierGrid.innerHTML = '';
            dossierGrid.classList.add('is-loading-profiles');

            const loadHint = document.createElement('div');
            loadHint.className = 'grid-load-hint';
            loadHint.id = 'gridLoadHint';
            loadHint.textContent = message;
            dossierGrid.appendChild(loadHint);
        };

        const renderGridSkeleton = (message = 'Opening database…') => {
            gridRenderGen++;
            dossierGrid.innerHTML = '';
            dossierGrid.classList.add('is-loading-profiles');

            if (!requiresSearchToBrowse()) {
                for (let i = 0; i < 6; i++) {
                    const sk = document.createElement('div');
                    sk.className = 'dossier-card dossier-card-skeleton';
                    sk.setAttribute('aria-hidden', 'true');
                    sk.innerHTML = '<div class="avatar skeleton-pulse"></div><div class="name skeleton-line skeleton-pulse"></div>';
                    dossierGrid.appendChild(sk);
                }
            }

            const loadHint = document.createElement('div');
            loadHint.className = 'grid-load-hint';
            loadHint.id = 'gridLoadHint';
            if (requiresSearchToBrowse()) {
                dossierGrid.appendChild(loadHint);
                renderArchiveSummaryPanel(loadHint);
                return;
            } else {
                loadHint.textContent = message;
            }
            dossierGrid.appendChild(loadHint);

            const bar = document.getElementById('docsPagination');
            const info = document.getElementById('docsPageInfo');
            if (bar && info && docsView === 'grid') {
                bar.classList.remove('hidden');
                info.textContent = message;
            }
        };

        const showArchiveShell = () => {
            docsView = 'grid';
            activeDossierId = null;
            dossierGrid.style.display = 'grid';
            dossierDetail.style.display = 'none';
            dossierForm.style.display = 'none';
            setGridControlsVisible(true);
            renderFilterBar();
            renderGridSkeleton('Opening database…');
            updateDocsBackButton();
        };

        const showBootOverlay = (msg) => {
            const el = document.getElementById('docsBootOverlay');
            if (!el) return;
            if (msg) el.textContent = msg;
            el.classList.remove('hidden');
            el.setAttribute('aria-hidden', 'false');
        };

        const hideBootOverlay = () => {
            const el = document.getElementById('docsBootOverlay');
            if (!el) return;
            el.classList.add('hidden');
            el.setAttribute('aria-hidden', 'true');
        };

        const normalizeSearchBlobPart = (val) => {
            if (val == null) return '';
            if (Array.isArray(val)) return val.map(normalizeSearchBlobPart).filter(Boolean).join(' ');
            return String(val);
        };

        const flattenSearchValues = (value, out = []) => {
            if (value == null) return out;
            if (Array.isArray(value)) {
                value.forEach(v => flattenSearchValues(v, out));
                return out;
            }
            if (typeof value === 'object') {
                Object.values(value).forEach(v => flattenSearchValues(v, out));
                return out;
            }
            const s = String(value).trim();
            if (s) out.push(s);
            return out;
        };

        const pushSearchParts = (parts, value) => {
            if (value == null || value === '') return;
            if (Array.isArray(value)) {
                value.forEach(v => pushSearchParts(parts, v));
                return;
            }
            const s = String(value).trim();
            if (s) parts.push(s);
        };

        const buildDossierSearchIndexFast = (d) => {
            const parts = [];
            pushSearchParts(parts, d.searchText);
            pushSearchParts(parts, d.name);
            pushSearchParts(parts, d.contact);
            pushSearchParts(parts, d.aliases);
            pushSearchParts(parts, d.codename);
            pushSearchParts(parts, d.occupation);
            pushSearchParts(parts, d.bio);
            pushSearchParts(parts, d.website);
            pushSearchParts(parts, d.location);
            pushSearchParts(parts, d.status);
            pushSearchParts(parts, d.dob);
            const mk = d.matchKeys || {};
            pushSearchParts(parts, mk.name);
            pushSearchParts(parts, mk.emails);
            pushSearchParts(parts, mk.phones);
            pushSearchParts(parts, mk.usernames);
            pushSearchParts(parts, mk.fbIds);
            const src = d.dbSource;
            if (src) {
                pushSearchParts(parts, src.rawLine);
                if (src.row) Object.values(src.row).forEach(v => pushSearchParts(parts, v));
                if (src.unmapped) Object.values(src.unmapped).forEach(v => pushSearchParts(parts, v));
            }
            (d.customFields || []).slice(0, 48).forEach(f => {
                pushSearchParts(parts, f.title);
                pushSearchParts(parts, f.value);
            });
            (d.links || []).slice(0, 12).forEach(l => {
                pushSearchParts(parts, l.url);
                pushSearchParts(parts, l.label);
            });
            const compositeSources = [
                d.name,
                src?.rawLine,
                src?.row?._rawLine,
                src?.unmapped?._rawLine
            ].filter(Boolean);
            compositeSources.forEach(s => {
                const str = String(s);
                if (!str.includes(' - ') && !/facebook/i.test(str)) return;
                try {
                    const parsed = parseCompositeIdentityLine(str);
                    if (parsed) {
                        pushSearchParts(parts, parsed.name);
                        pushSearchParts(parts, parsed.phone);
                        pushSearchParts(parts, parsed.facebookUrl);
                    }
                } catch (e) { /* ignore */ }
            });
            const textParts = parts.filter(Boolean);
            const text = textParts.join(' ').toLowerCase();
            const digitParts = textParts.map(normalizeSearchDigits).filter(s => s.length > 0);
            return { text, digitBlob: [...new Set(digitParts)].join(' ') };
        };

        const buildDossierSearchIndex = (d) => {
            const tags = parseTags(d.tags);
            const mk = d.matchKeys || {};
            let displayName = String(d.name || '').trim();
            if (!displayName || !isValidPersonName(displayName)) {
                try { displayName = getRecordDisplayName(d) || displayName; } catch (e) { /* ignore */ }
            }
            let portraitName = displayName;
            if ((d.type || 'person') === 'person') {
                try {
                    const cap = getPersonPortraitCaption(d);
                    if (cap?.name) portraitName = cap.name;
                } catch (e) { /* ignore */ }
            }
            const gender = getPersonGender(d);
            const location = assembleNaturalLocation(d) || d.location || '';
            const nationalId = findCustomFieldValue(d, /national\s*id|^id$|ת\.?ז|מספר\s*זהות/i);
            const dbSourceParts = d.dbSource
                ? [
                    ...flattenSearchValues(d.dbSource.row),
                    ...flattenSearchValues(d.dbSource.unmapped),
                    ...flattenSearchValues(d.dbSource.sources),
                    d.dbSource.rawLine || ''
                ]
                : [];
            const textParts = [
                d.id,
                d.name, displayName, portraitName, d.codename, d.occupation, normalizeSearchBlobPart(d.aliases),
                d.bio, location, d.website, d.contact, d.status, d.dob, d.nationality,
                gender,
                nationalId,
                tags.join(' '),
                ...(d.customFields || []).map(f => `${f.title} ${f.value}`),
                ...(d.links || []).map(l => `${l.url} ${l.label}`),
                ...(d.videos || []).map(v => `${v.url} ${v.title}`),
                mk.name,
                ...(mk.emails || []),
                ...(mk.phones || []),
                ...(mk.usernames || []),
                ...(mk.fbIds || []),
                ...dbSourceParts
            ].filter(Boolean);
            const text = textParts.join(' ').toLowerCase();
            const digitParts = textParts.map(normalizeSearchDigits).filter(s => s.length > 0);
            const digitBlob = [...new Set(digitParts)].join(' ');
            return { text, digitBlob };
        };

        const buildDossierSearchBlob = (d) => buildDossierSearchIndexFast(d).text;

        const getDossierSearchMeta = (d) => {
            const tags = parseTags(d.tags);
            if (d._meta?.searchBlob != null && d._meta.searchDigitBlob != null) {
                d._meta.tags = tags;
                if (d._meta.country == null) d._meta.country = extractCountryFromDossier(d);
                return d._meta;
            }
            const built = buildDossierSearchIndexFast(d);
            if (!d._meta) {
                d._meta = {
                    tags,
                    country: extractCountryFromDossier(d),
                    searchBlob: built.text,
                    searchDigitBlob: built.digitBlob
                };
            } else {
                d._meta.tags = tags;
                if (d._meta.country == null) d._meta.country = extractCountryFromDossier(d);
                d._meta.searchBlob = built.text;
                d._meta.searchDigitBlob = built.digitBlob;
            }
            return d._meta;
        };

        const repairDossierNameIfNeeded = (d) => {
            if (isValidPersonName(d.name) && !/^Record\s+\d+/i.test(String(d.name || '').trim())) return false;
            const sources = [
                d.dbSource?.rawLine,
                d.dbSource?.row?._rawLine,
                d.dbSource?.unmapped?._rawLine,
                d.name,
                ...(d.dbSource?.row ? Object.values(d.dbSource.row) : []),
                ...(d.dbSource?.unmapped ? Object.values(d.dbSource.unmapped) : [])
            ].filter(Boolean);
            for (const s of sources) {
                const parsed = parseCompositeIdentityLine(String(s));
                if (parsed?.name && isValidPersonName(parsed.name)) {
                    d.name = parsed.name;
                    if (d._meta) {
                        delete d._meta.searchBlob;
                        delete d._meta.searchDigitBlob;
                    }
                    return true;
                }
            }
            return false;
        };

        const ensureDossierMeta = (d) => {
            repairDossierNameIfNeeded(d);
            const storedRawLine = d.dbSource?.rawLine || d.dbSource?.row?._rawLine || d.dbSource?.unmapped?._rawLine;
            if (storedRawLine && (!d.name || !isValidPersonName(d.name))) {
                professionalizeMappedPersona(d, { _rawLine: String(storedRawLine) });
                if (d._meta) {
                    d._meta.searchBlob = null;
                    d._meta.searchDigitBlob = null;
                }
            }
            return getDossierSearchMeta(d);
        };

        const profileMatchesSearchMeta = (meta, rawQuery) => {
            const query = normalizeSearchQuery(rawQuery);
            if (!query) return true;
            const blob = meta.searchBlob || '';
            const digitBlob = meta.searchDigitBlob || '';

            const matchText = (needle) => !!needle && blob.includes(String(needle).toLowerCase());
            const matchDigits = (needle) => {
                const digits = normalizeSearchDigits(needle);
                return digits.length > 0 && digitBlob.includes(digits);
            };

            if (matchText(query) || matchDigits(query)) return true;

            const tokens = getSearchTokens(query);
            if (tokens.length > 1) {
                return tokens.every(token => matchText(token) || matchDigits(token));
            }
            return false;
        };

        const dossierMatchesSearch = (d, rawQuery) => profileMatchesSearchMeta(getDossierSearchMeta(d), rawQuery);

        const getFilterSignature = () => [
            activeTypeFilter, activeTagFilter, activeCountryFilter, currentSortMode, getArchiveCount(), profileStoreMode ? 'ps1' : 'ps0'
        ].join('\0');

        const saveFilteredCache = (cacheKey, indices, q, idList = null) => {
            filteredCache = {
                key: cacheKey,
                indices: idList ? null : indices,
                idList: idList || null,
                usesProfileIds: !!idList,
                searchQuery: q,
                filterSig: getFilterSignature()
            };
        };

        const profilePassesArchiveFilters = (d, meta, q) => {
            if (activeTypeFilter !== 'all' && (d.type || 'person') !== activeTypeFilter) return false;
            if (activeTagFilter !== 'all' && !meta.tags.some(t => t.toLowerCase() === activeTagFilter.toLowerCase())) return false;
            if (activeCountryFilter !== 'all' && meta.country !== activeCountryFilter) return false;
            if (q && !profileMatchesSearchMeta(meta, q)) return false;
            return true;
        };

        const profilePassesArchiveFiltersQuick = (d, q) => {
            return profilePassesArchiveFilters(d, getDossierSearchMeta(d), q);
        };

        /** Lightweight filter check for IndexedDB cursor scans (avoids building full _meta). */
        const profilePassesArchiveFiltersStoreScan = (d, q) => {
            if (activeTypeFilter !== 'all' && (d.type || 'person') !== activeTypeFilter) return false;
            const needsMeta = activeTagFilter !== 'all' || activeCountryFilter !== 'all';
            if (needsMeta) {
                return profilePassesArchiveFiltersQuick(d, q);
            }
            if (q) {
                let blob = '';
                let digitBlob = '';
                if (d.searchText) {
                    blob = String(d.searchText).toLowerCase();
                    digitBlob = normalizeSearchDigits(d.searchText);
                } else {
                    const built = buildDossierSearchIndexFast(d);
                    blob = built.text;
                    digitBlob = built.digitBlob;
                }
                if (!profileMatchesSearchMeta({ searchBlob: blob, searchDigitBlob: digitBlob, tags: [], country: null }, q)) {
                    return false;
                }
            }
            return true;
        };

        const ensureFilterIndexLazy = () => {
            if (filterIndexCache) return Promise.resolve(filterIndexCache);
            if (filterIndexPromise) return filterIndexPromise;
            if (getArchiveCount() <= 500) return Promise.resolve(null);
            filterIndexPromise = buildFilterIndexAsync();
            filterIndexPromise.then(() => renderFilterBar()).catch(() => {});
            return filterIndexPromise;
        };

        const sortFilteredIndices = (indices) => {
            const sortMode = currentSortMode;
            if (sortMode === 'newest') {
                return indices.sort((a, b) => (dossiers[b].createdAt || 0) - (dossiers[a].createdAt || 0));
            }
            if (sortMode === 'oldest') {
                return indices.sort((a, b) => (dossiers[a].createdAt || 0) - (dossiers[b].createdAt || 0));
            }
            if (sortMode === 'za') {
                return indices.sort((a, b) => (dossiers[b].name || '').localeCompare(dossiers[a].name || ''));
            }
            return indices.sort((a, b) => (dossiers[a].name || '').localeCompare(dossiers[b].name || ''));
        };

        const buildFilteredIndicesSync = (q) => {
            const indices = [];
            for (let j = 0; j < dossiers.length; j++) {
                if (profilePassesArchiveFiltersQuick(dossiers[j], q)) indices.push(j);
            }
            return sortFilteredIndices(indices);
        };

        const tryNarrowFilteredIndices = (q, cacheKey) => {
            const prev = filteredCache;
            if (!prev.filterSig || prev.filterSig !== getFilterSignature()) return null;
            const prevQ = prev.searchQuery || '';
            if (!q || !prevQ || q.length <= prevQ.length || !q.startsWith(prevQ)) return null;

            if (prev.idList?.length) {
                const ids = [];
                for (let i = 0; i < prev.idList.length; i++) {
                    const doc = resolveProfileSync(prev.idList[i]);
                    if (doc && profilePassesArchiveFiltersQuick(doc, q)) ids.push(prev.idList[i]);
                }
                saveFilteredCache(cacheKey, null, q, ids);
                return ids;
            }

            if (!prev.indices?.length) return null;
            const indices = [];
            for (let i = 0; i < prev.indices.length; i++) {
                const idx = prev.indices[i];
                if (profilePassesArchiveFiltersQuick(dossiers[idx], q)) indices.push(idx);
            }
            sortFilteredIndices(indices);
            saveFilteredCache(cacheKey, indices, q);
            return indices;
        };

        let filteredListPromise = null;
        let filteredListPromiseKey = '';

        const buildFilteredListAsync = (cacheKey) => {
            if (filteredListPromise && filteredListPromiseKey === cacheKey) return filteredListPromise;

            const q = getActiveSearchQuery();
            const narrowed = tryNarrowFilteredIndices(q, cacheKey);
            if (narrowed) {
                filteredListPromiseKey = cacheKey;
                filteredListPromise = Promise.resolve(narrowed);
                filteredListPromise.then(() => {
                    if (getFilterCacheKey() === cacheKey && docsView === 'grid') scheduleRenderGrid({ force: true });
                });
                return filteredListPromise;
            }

            const scanGen = ++searchScanGeneration;
            const chunkSize = q ? FILTER_SCAN_CHUNK_SEARCH : FILTER_SCAN_CHUNK;
            filteredListPromiseKey = cacheKey;
            filteredListPromise = (async () => {
                if (requiresSearchToBrowse() && !hasActiveSearchQuery()) {
                    saveFilteredCache(cacheKey, null, q, []);
                    filteredListPromise = null;
                    filteredListPromiseKey = '';
                    return [];
                }
                if (profileStoreMode && typeof DeusProfileStore !== 'undefined') {
                    const ids = [];
                    const seenIds = new Set();
                    let lastPartialAt = 0;

                    // ── Phase 1: Fast prefix search using nameLower index (instant) ──
                    if (q && typeof DeusProfileStore.searchByPrefix === 'function') {
                        renderSearchProgress(1, 0, 0); // show indeterminate bar
                        try {
                            await DeusProfileStore.searchByPrefix(q, {
                                limit: docsPageSize * 4,
                                onBatch: (batch, total) => {
                                    if (scanGen !== searchScanGeneration || getFilterCacheKey() !== cacheKey) return;
                                    batch.forEach(doc => {
                                        const row = migrateDossier(doc);
                                        if (profilePassesArchiveFiltersStoreScan(row, q) && !seenIds.has(doc.id)) {
                                            seenIds.add(doc.id);
                                            ids.push(doc.id);
                                            cacheProfileWorking(row);
                                        }
                                    });
                                    if (ids.length > lastPartialAt) {
                                        saveFilteredCache(cacheKey, null, q, ids.slice());
                                        lastPartialAt = ids.length;
                                        if (docsView === 'grid') scheduleRenderGrid({ force: true });
                                    }
                                    renderSearchProgress(total, 0, ids.length);
                                },
                                onProgress: (count) => {
                                    renderSearchProgress(count, 0, ids.length);
                                }
                            });
                        } catch (e) {
                            console.warn('Fast prefix search failed, falling back', e);
                        }
                        if (scanGen !== searchScanGeneration || getFilterCacheKey() !== cacheKey) {
                            renderSearchProgress(0, 0, 0, true);
                            return null;
                        }
                        // Show fast results immediately
                        if (ids.length) {
                            saveFilteredCache(cacheKey, null, q, ids.slice());
                            if (docsView === 'grid') scheduleRenderGrid({ force: true });
                        }
                    }

                    // ── Phase 2: Full scan for substring/deep matches ──
                    renderSearchProgress(1, getArchiveCount(), ids.length || 0);
                    await DeusProfileStore.iterate((doc) => {
                        if (scanGen !== searchScanGeneration || getFilterCacheKey() !== cacheKey) return false;
                        if (seenIds.has(doc.id)) return true; // skip already found
                        const row = migrateDossier(doc);
                        if (profilePassesArchiveFiltersStoreScan(row, q)) {
                            seenIds.add(doc.id);
                            ids.push(doc.id);
                        }
                        if (ids.length - lastPartialAt >= FILTER_PARTIAL_RENDER_EVERY) {
                            saveFilteredCache(cacheKey, null, q, ids.slice());
                            lastPartialAt = ids.length;
                            if (docsView === 'grid') scheduleRenderGrid({ force: true });
                        }
                        return true;
                    }, { yieldFn: yieldToMainThread, onProgress: (scanned, total) => {
                        try { setArchiveSyncProgress(scanned || 0, total || 0, 'search', total ? scanned >= total : false); } catch (_) {}
                        try { renderSearchProgress(scanned || 0, total || 0, ids.length); } catch (_) {}
                        if (docsView === 'grid') {
                            const totalProfiles = getArchiveCount();
                            const qDisplay = q ? `Searching ${totalProfiles.toLocaleString()} profiles for “${q}”…` : `Scanning ${totalProfiles.toLocaleString()} profiles…`;
                            updateGridLoadHint(qDisplay);
                        }
                    } });
                    if (scanGen !== searchScanGeneration || getFilterCacheKey() !== cacheKey) {
                        renderSearchProgress(0, 0, 0, true);
                        return null;
                    }
                    saveFilteredCache(cacheKey, null, q, ids);
                    try { setArchiveSyncProgress(0, 0, 'idle', true); } catch (_) {}
                    renderSearchProgress(0, 0, 0, true);
                    filteredListPromise = null;
                    filteredListPromiseKey = '';
                    return ids;
                }

                const result = [];
                let lastPartialAt = 0;
                renderSearchProgress(0, dossiers.length, 0);
                for (let i = 0; i < dossiers.length; i += chunkSize) {
                    if (scanGen !== searchScanGeneration || getFilterCacheKey() !== cacheKey) {
                        renderSearchProgress(0, 0, 0, true);
                        return null;
                    }
                    const end = Math.min(i + chunkSize, dossiers.length);
                    for (let j = i; j < end; j++) {
                        if (profilePassesArchiveFiltersQuick(dossiers[j], q)) result.push(j);
                    }
                    if (result.length - lastPartialAt >= FILTER_PARTIAL_RENDER_EVERY || end >= dossiers.length) {
                        saveFilteredCache(cacheKey, result.slice(), q);
                        lastPartialAt = result.length;
                        if (docsView === 'grid') scheduleRenderGrid({ force: true });
                    }
                    // report progress for in-memory scans
                    try { setArchiveSyncProgress(end, dossiers.length, 'search', end >= dossiers.length); } catch (_) {}
                    try { renderSearchProgress(end, dossiers.length, result.length); } catch (_) {}
                    await yieldToMainThread();
                }
                if (scanGen !== searchScanGeneration || getFilterCacheKey() !== cacheKey) {
                    renderSearchProgress(0, 0, 0, true);
                    return null;
                }
                sortFilteredIndices(result);
                saveFilteredCache(cacheKey, result, q);
                try { setArchiveSyncProgress(0, 0, 'idle', true); } catch (_) {}
                renderSearchProgress(0, 0, 0, true);
                filteredListPromise = null;
                filteredListPromiseKey = '';
                return result;
            })();
            filteredListPromise.then(() => {
                if (scanGen !== searchScanGeneration || getFilterCacheKey() !== cacheKey) return;
                if (docsView === 'grid') scheduleRenderGrid({ force: true });
            }).catch((err) => {
                console.warn('Archive search failed', err);
                filteredListPromise = null;
                filteredListPromiseKey = '';
                if (docsView === 'grid') scheduleRenderGrid({ force: true });
            });
            return filteredListPromise;
        };

        const getArchivePageAsync = async (startIndex, pageSize) => {
            if (isBrowseWithoutSearch()) {
                return { items: [], total: 0, sortPending: false, filterPending: false, searchRequired: true };
            }
            if (!profileStoreMode || typeof DeusProfileStore === 'undefined') {
                return getArchivePage(startIndex, pageSize);
            }

            const q = getActiveSearchQuery();
            const noFilters = isNoArchiveFilters();

            if (noFilters) {
                const ids = await DeusProfileStore.getPageIds(startIndex, pageSize, currentSortMode);
                const items = await fetchProfilesByIds(ids);
                return { items, total: archiveProfileCount, sortPending: false, filterPending: false };
            }

            const cacheKey = getFilterCacheKey();
            let idList = filteredCache.key === cacheKey && filteredCache.idList ? filteredCache.idList : null;
            if (!idList && !profileStoreMode && filteredCache.key === cacheKey && filteredCache.indices) {
                idList = filteredCache.indices.map(i => dossiers[i]?.id).filter(Boolean);
            }
            if (!idList) {
                if (getArchiveCount() > SORT_ASYNC_THRESHOLD) {
                    buildFilteredListAsync(cacheKey);
                    const partial = filteredCache.key === cacheKey && filteredCache.idList ? filteredCache.idList : null;
                    if (partial?.length) {
                        const pageIds = partial.slice(startIndex, startIndex + pageSize);
                        const items = await fetchProfilesByIds(pageIds);
                        return { items, total: partial.length, sortPending: false, filterPending: !!filteredListPromise };
                    }
                    return { items: [], total: 0, sortPending: false, filterPending: true };
                }
                const syncIds = buildFilteredIndicesSync(q).map(i => dossiers[i]?.id).filter(Boolean);
                saveFilteredCache(cacheKey, null, q, syncIds);
                idList = syncIds;
            }

            const total = idList.length;
            const pageIds = idList.slice(startIndex, startIndex + pageSize);
            const items = await fetchProfilesByIds(pageIds);
            return { items, total, sortPending: false, filterPending: false };
        };

        const warmSearchMetaAsync = () => {
            if (searchMetaWarmPromise) return searchMetaWarmPromise;
            searchMetaWarmPromise = (async () => {
                let repaired = 0;
                if (profileStoreMode && typeof DeusProfileStore !== 'undefined') {
                    await DeusProfileStore.iterate((doc) => {
                        const d = migrateDossier(doc);
                        if (repairDossierNameIfNeeded(d)) repaired++;
                        getDossierSearchMeta(d);
                        return true;
                    }, { yieldFn: yieldToMainThread });
                    if (repaired >= 500) {
                        invalidateDossierCaches();
                        bumpFilteredList();
                    }
                    searchMetaWarmPromise = null;
                    return;
                }
                for (let i = 0; i < dossiers.length; i += FILTER_SCAN_CHUNK_SEARCH) {
                    const end = Math.min(i + FILTER_SCAN_CHUNK_SEARCH, dossiers.length);
                    for (let j = i; j < end; j++) {
                        const d = dossiers[j];
                        if (repairDossierNameIfNeeded(d)) repaired++;
                        getDossierSearchMeta(d);
                    }
                    if (repaired >= 500) {
                        repaired = 0;
                        bumpFilteredList();
                        if (getActiveSearchQuery() && docsView === 'grid') scheduleRenderGrid({ force: true });
                    }
                    await yieldToMainThread();
                }
            })().finally(() => { searchMetaWarmPromise = null; });
            return searchMetaWarmPromise;
        };

        const sortDossierList = (list) => {
            const sortMode = currentSortMode;
            if (sortMode === 'newest') return list.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
            if (sortMode === 'oldest') return list.sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
            if (sortMode === 'za') return list.sort((a, b) => b.name.localeCompare(a.name));
            return list.sort((a, b) => a.name.localeCompare(b.name));
        };

        const warmDossierMetaAsync = () => {
            if (metaBuildPromise) return metaBuildPromise;
            metaBuildPromise = (async () => {
                if (profileStoreMode && typeof DeusProfileStore !== 'undefined') {
                    await DeusProfileStore.iterate((doc) => {
                        ensureDossierMeta(migrateDossier(doc));
                        return true;
                    }, { yieldFn: yieldToMainThread });
                    return;
                }
                for (let i = 0; i < dossiers.length; i += META_BUILD_CHUNK) {
                    dossiers.slice(i, i + META_BUILD_CHUNK).forEach(ensureDossierMeta);
                    await yieldToMainThread();
                }
            })();
            return metaBuildPromise;
        };

        const buildFilterIndexAsync = async () => {
            if (filterIndexCache) return filterIndexCache;
            if (filterIndexPromise) return filterIndexPromise;
            filterIndexPromise = (async () => {
                await warmDossierMetaAsync();
                const tags = new Map();
                const countries = new Map();
                if (profileStoreMode && typeof DeusProfileStore !== 'undefined') {
                    await DeusProfileStore.iterate((doc) => {
                        const meta = ensureDossierMeta(migrateDossier(doc));
                        meta.tags.forEach(t => tags.set(t, (tags.get(t) || 0) + 1));
                        if (meta.country) countries.set(meta.country, (countries.get(meta.country) || 0) + 1);
                        return true;
                    }, { yieldFn: yieldToMainThread });
                } else {
                    for (let i = 0; i < dossiers.length; i += META_BUILD_CHUNK) {
                        dossiers.slice(i, i + META_BUILD_CHUNK).forEach(d => {
                            const meta = ensureDossierMeta(d);
                            meta.tags.forEach(t => tags.set(t, (tags.get(t) || 0) + 1));
                            if (meta.country) countries.set(meta.country, (countries.get(meta.country) || 0) + 1);
                        });
                        await yieldToMainThread();
                    }
                }
                filterIndexCache = { tags, countries };
                return filterIndexCache;
            })();
            return filterIndexPromise;
        };

        const getFilterCacheKey = () => [
            activeTypeFilter, activeTagFilter, activeCountryFilter,
            getActiveSearchQuery(), currentSortMode, getArchiveCount()
        ].join('\0');

        const getAllTags = () => {
            if (filterIndexCache) {
                return [...filterIndexCache.tags.keys()].sort((a, b) => a.localeCompare(b));
            }
            const set = new Set();
            dossiers.forEach(d => ensureDossierMeta(d).tags.forEach(t => set.add(t)));
            return [...set].sort((a, b) => a.localeCompare(b));
        };

        const getAllCountries = () => {
            if (filterIndexCache) {
                return [...filterIndexCache.countries.entries()]
                    .sort((a, b) => b[1] - a[1] || String(a[0]).localeCompare(String(b[0])));
            }
            const counts = new Map();
            dossiers.forEach(d => {
                const c = ensureDossierMeta(d).country;
                if (!c) return;
                counts.set(c, (counts.get(c) || 0) + 1);
            });
            return [...counts.entries()]
                .sort((a, b) => b[1] - a[1] || String(a[0]).localeCompare(String(b[0])));
        };

        const updateFilterSummaries = () => {
            const typeSummary = document.getElementById('typeFilterSummary');
            const tagSummary = document.getElementById('tagFilterSummary');
            const countrySummary = document.getElementById('countryFilterSummary');
            if (typeSummary) {
                typeSummary.textContent = PERSONA_TYPES.find(t => t.id === activeTypeFilter)?.label || 'All';
            }
            if (tagSummary) {
                tagSummary.textContent = activeTagFilter === 'all' ? 'All tags' : activeTagFilter;
            }
            if (countrySummary) {
                countrySummary.textContent = activeCountryFilter === 'all'
                    ? 'All countries'
                    : getCountryLabel(activeCountryFilter);
            }

            document.getElementById('filterSectionType')?.classList.toggle('has-active', activeTypeFilter !== 'all');
            document.getElementById('filterSectionTags')?.classList.toggle('has-active', activeTagFilter !== 'all');
            document.getElementById('filterSectionCountry')?.classList.toggle('has-active', activeCountryFilter !== 'all');
            updateFiltersToggleBadge();
        };

        const renderFilterChip = (host, label, value, active, onClick, count) => {
            const chip = document.createElement('button');
            chip.type = 'button';
            chip.className = 'filter-chip' + (active ? ' active' : '');
            chip.title = label;
            chip.onclick = onClick;
            chip.appendChild(document.createTextNode(label));
            if (count != null) {
                const span = document.createElement('span');
                span.className = 'filter-chip-count';
                span.textContent = ` (${count.toLocaleString()})`;
                chip.appendChild(span);
            }
            host.appendChild(chip);
        };

        const renderFilterBar = () => {
            const typeEl = document.getElementById('typeFilters');
            const tagEl = document.getElementById('tagFilters');
            const countryEl = document.getElementById('countryFilters');
            if (!typeEl || !tagEl || !countryEl) return;

            typeEl.innerHTML = '';
            PERSONA_TYPES.forEach(t => {
                renderFilterChip(typeEl, t.label, t.id, activeTypeFilter === t.id, () => setTypeFilter(t.id));
            });

            tagEl.innerHTML = '';
            const needsFilterIndex = getArchiveCount() > 500;
            if (!filterIndexCache && needsFilterIndex && (profileStoreMode ? (filterSectionsOpen.tags || filterSectionsOpen.country) : true)) {
                if (profileStoreMode && !filterIndexPromise) ensureFilterIndexLazy();
                tagEl.innerHTML = '<span class="grid-load-hint">Loading tags…</span>';
            } else if (!filterIndexCache && needsFilterIndex && profileStoreMode) {
                renderFilterChip(tagEl, 'All tags', 'all', activeTagFilter === 'all', () => setTagFilter('all'));
                tagEl.insertAdjacentHTML('beforeend', '<span class="grid-load-hint" style="display:block;margin-top:6px">Expand tags to load filter list</span>');
            } else {
                renderFilterChip(tagEl, 'All tags', 'all', activeTagFilter === 'all', () => setTagFilter('all'));
                getAllTags().forEach(tag => {
                    renderFilterChip(tagEl, tag, tag, activeTagFilter === tag, () => setTagFilter(tag));
                });
            }

            countryEl.innerHTML = '';
            if (!filterIndexCache && needsFilterIndex && (profileStoreMode ? (filterSectionsOpen.tags || filterSectionsOpen.country) : true)) {
                if (profileStoreMode && !filterIndexPromise) ensureFilterIndexLazy();
                countryEl.innerHTML = '<span class="grid-load-hint">Loading countries…</span>';
            } else if (!filterIndexCache && needsFilterIndex && profileStoreMode) {
                renderFilterChip(countryEl, 'All countries', 'all', activeCountryFilter === 'all', () => setCountryFilter('all'));
                countryEl.insertAdjacentHTML('beforeend', '<span class="grid-load-hint" style="display:block;margin-top:6px">Expand countries to load filter list</span>');
            } else {
                renderFilterChip(countryEl, 'All countries', 'all', activeCountryFilter === 'all', () => setCountryFilter('all'));
                getAllCountries().slice(0, 120).forEach(([country, count]) => {
                    const label = getCountryLabel(country);
                    renderFilterChip(
                        countryEl,
                        label,
                        country,
                        activeCountryFilter === country,
                        () => setCountryFilter(country),
                        count
                    );
                });
            }

            Object.keys(filterSectionsOpen).forEach(key => {
                const section = document.querySelector(`.filter-section[data-filter="${key}"]`);
                if (section) {
                    section.classList.toggle('open', filterSectionsOpen[key]);
                    const btn = section.querySelector('.filter-section-toggle');
                    btn?.setAttribute('aria-expanded', filterSectionsOpen[key] ? 'true' : 'false');
                    const hint = btn?.querySelector('.filter-expand-hint');
                    if (hint) hint.textContent = filterSectionsOpen[key] ? 'Collapse' : 'Expand';
                }
            });

            syncFiltersBarUi();
            updateFilterSummaries();
        };

        let archiveSourceStatsCache = null;
        let archiveSourceStatsPromise = null;

        const invalidateArchiveSourceStatsCache = () => {
            archiveSourceStatsCache = null;
            archiveSourceStatsPromise = null;
            localStorage.removeItem('deus_docs_archive_stats');
            localStorage.removeItem('deus_docs_archive_total');
        };

        const getDbSourceKey = (src) => {
            if (!src?.fileName && !src?.table && !src?.formatLabel) return '__manual__';
            return `${src.fileName || ''}\0${src.table || ''}`;
        };

        const getDbSourceLabel = (src) => {
            if (!src?.fileName && !src?.table && !src?.formatLabel) return 'Manual entries';
            const parts = [src.fileName || src.formatLabel || 'Unknown database'];
            if (src.table) parts.push(src.table);
            return parts.filter(Boolean).join(' · ');
        };

        const bumpArchiveSourceDoc = (map, doc) => {
            if (!doc || doc.id === DEUS_PERSONA_ID) return;
            const key = getDbSourceKey(doc.dbSource);
            const label = getDbSourceLabel(doc.dbSource);
            const cur = map.get(key) || {
                key,
                label,
                fileName: doc.dbSource?.fileName || '',
                table: doc.dbSource?.table || '',
                count: 0
            };
            cur.count++;
            map.set(key, cur);
        };

        const buildArchiveSourceStatsFromDocs = (docs) => {
            const map = new Map();
            (docs || []).forEach(doc => bumpArchiveSourceDoc(map, migrateDossier(doc)));
            return Array.from(map.values()).sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
        };

        const scanArchiveSourceStats = async () => {
            const map = new Map();
            if (profileStoreMode && typeof DeusProfileStore !== 'undefined') {
                await DeusProfileStore.iterate((doc) => {
                    bumpArchiveSourceDoc(map, migrateDossier(doc));
                    return true;
                }, { yieldFn: yieldToMainThread });
            } else {
                dossiers.forEach(doc => bumpArchiveSourceDoc(map, migrateDossier(doc)));
            }
            return Array.from(map.values()).sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
        };

        const persistArchiveSourceStats = async (stats) => {
            if (typeof DeusProfileStore === 'undefined') return;
            const meta = (await DeusProfileStore.getMeta()) || { version: 3, count: 0 };
            const total = stats.reduce((sum, row) => sum + row.count, 0);
            await DeusProfileStore.setMeta({
                ...meta,
                importSources: stats,
                importSourcesTotal: total,
                importSourcesAt: Date.now()
            });
            // Also persist a server-side copy so it survives website/backend restarts.
            try {
                fetch('/api/archive', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ meta: { importSources: stats, importSourcesTotal: total, importSourcesAt: Date.now() } })
                }).catch(() => {});
            } catch (e) {}
        };

        // Try to pull server-side archive meta and merge into local store.
        const syncArchiveMetaFromServer = async () => {
            if (typeof DeusProfileStore === 'undefined') return;
            try {
                const res = await fetch('/api/archive');
                if (!res.ok) return;
                const data = await res.json();
                const srv = data?.archive?.meta || data?.archive || null;
                if (!srv) return;
                const localMeta = await DeusProfileStore.getMeta();
                const srvTs = srv.importSourcesAt || srv.savedAt || 0;
                const localTs = localMeta?.importSourcesAt || localMeta?.updatedAt || 0;
                if (!localMeta || srvTs > localTs) {
                    // Merge minimal fields
                    const merged = { ...(localMeta || {}), ...(srv || {}) };
                    await DeusProfileStore.setMeta(merged);
                }
            } catch (e) {
                // ignore
            }
        };

        // Poll until DeusProfileStore is available, then sync once.
        (function waitForProfileStore(retries = 10) {
            if (typeof DeusProfileStore !== 'undefined') {
                syncArchiveMetaFromServer().catch(() => {});
            } else if (retries > 0) {
                setTimeout(() => waitForProfileStore(retries - 1), 800);
            }
        })();

        const getArchiveSourceStats = async () => {
            if (archiveSourceStatsCache) return archiveSourceStatsCache;
            if (archiveSourceStatsPromise) return archiveSourceStatsPromise;
            archiveSourceStatsPromise = (async () => {
                const total = getArchiveCount();
                if (!total) {
                    archiveSourceStatsCache = [];
                    return archiveSourceStatsCache;
                }
                if (typeof DeusProfileStore !== 'undefined') {
                    const meta = await DeusProfileStore.getMeta();
                    if (meta?.importSources?.length) {
                        archiveSourceStatsCache = meta.importSources;
                        return archiveSourceStatsCache;
                    }
                } else if (dossiers.length) {
                    archiveSourceStatsCache = buildArchiveSourceStatsFromDocs(dossiers);
                    return archiveSourceStatsCache;
                }
                const stats = await scanArchiveSourceStats();
                await persistArchiveSourceStats(stats);
                archiveSourceStatsCache = stats;
                return stats;
            })().finally(() => {
                archiveSourceStatsPromise = null;
            });
            return archiveSourceStatsPromise;
        };

        const refreshArchiveSourceStatsAfterImport = async (filename, addedCount) => {
            invalidateArchiveSourceStatsCache();
            if (!filename || !addedCount) {
                const stats = await scanArchiveSourceStats();
                await persistArchiveSourceStats(stats);
                archiveSourceStatsCache = stats;
                return;
            }
            if (typeof DeusProfileStore !== 'undefined') {
                const meta = (await DeusProfileStore.getMeta()) || { version: 3, count: 0 };
                const currentStats = meta.importSources || [];
                const existing = currentStats.find(s => s.label === filename);
                if (existing) existing.count += addedCount;
                else currentStats.push({ label: filename, count: addedCount });
                currentStats.sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
                const newTotal = (meta.importSourcesTotal || 0) + addedCount;
                await DeusProfileStore.setMeta({
                    ...meta,
                    importSources: currentStats,
                    importSourcesTotal: newTotal,
                    importSourcesAt: Date.now()
                });
                archiveSourceStatsCache = currentStats;
            }
        };

        const renderArchiveSummaryPanel = async (panel) => {
            if (!panel?.isConnected) return;

            const drawStats = (statsArray, totalCount) => {
                if (!panel.isConnected) return;
                const listHtml = statsArray.length
                    ? statsArray.map(row => `
                        <div class="grid-db-source-row">
                            <span class="grid-db-source-name">${escapeHtml(row.label)}</span>
                            <span class="grid-db-source-count">${Number(row.count).toLocaleString()} profiles</span>
                        </div>
                    `).join('')
                    : `<div class="grid-db-source-empty">No imported databases yet. Use <strong>+ Import database</strong> to add profiles.</div>`;
                panel.innerHTML = `
                    <div class="grid-search-empty-title">Archive databases</div>
                    <div class="grid-db-source-list">${listHtml}</div>
                    <div class="grid-search-empty-total">${Number(totalCount).toLocaleString()} total profiles</div>
                    <div class="grid-search-empty-sub">Type at least ${getMinSearchQueryLength()} characters in the search box to query ${Number(totalCount).toLocaleString()} profiles. Data stays in your local database and loads on demand.</div>
                `;
            };

            let cachedStats = null;
            let cachedTotal = 0;
            try {
                const c = localStorage.getItem('deus_docs_archive_stats');
                const t = localStorage.getItem('deus_docs_archive_total');
                if (c) cachedStats = JSON.parse(c);
                if (t) cachedTotal = Number(t) || 0;
            } catch(e) {}

            if (cachedStats) {
                drawStats(cachedStats, cachedTotal);
            } else {
                panel.innerHTML = `<div class="grid-search-empty-title">Loading archive summary…</div>`;
            }

            try {
                const stats = await getArchiveSourceStats();
                const total = getArchiveCount();
                
                // Normalize stats to precisely match the actual DB total
                if (stats.length > 0 && total > 0) {
                    const statsSum = stats.reduce((sum, row) => sum + row.count, 0);
                    if (statsSum !== total && statsSum > 0) {
                        const ratio = total / statsSum;
                        let runningSum = 0;
                        for (let i = 0; i < stats.length; i++) {
                            if (i === stats.length - 1) {
                                stats[i].count = total - runningSum;
                            } else {
                                stats[i].count = Math.round(stats[i].count * ratio);
                                runningSum += stats[i].count;
                            }
                        }
                    }
                } else if (stats.length > 0 && total === 0) {
                    stats.forEach(s => s.count = 0);
                }

                localStorage.setItem('deus_docs_archive_stats', JSON.stringify(stats));
                localStorage.setItem('deus_docs_archive_total', String(total));
                drawStats(stats, total);
            } catch (e) {
                console.warn('Archive source stats failed', e);
            }
        };

        const idbLoadDossiers = async () => {
            const db = await openImportIdb();
            try {
                const meta = await idbArchiveGet(db, DOCS_ARCHIVE_META_KEY);
                if (meta?.shards > 0) {
                    const all = [];
                    for (let s = 0; s < meta.shards; s++) {
                        const shard = await idbArchiveGet(db, `shard_${s}`);
                        if (Array.isArray(shard) && shard.length) all.push(...shard);
                        if (s % 2 === 1) await yieldToMainThread();
                    }
                    return all;
                }
                return await idbArchiveGet(db, DOCS_ARCHIVE_KEY);
            } finally {
                db.close();
            }
        };

        const idbLoadArchiveMeta = async (db) => {
            const meta = await idbArchiveGet(db, DOCS_ARCHIVE_META_KEY);
            if (meta?.shards > 0) {
                return { sharded: true, shards: meta.shards, count: meta.count || 0 };
            }
            const legacy = await idbArchiveGet(db, DOCS_ARCHIVE_KEY);
            if (Array.isArray(legacy)) return { sharded: false, count: legacy.length, legacy };
            return { sharded: false, count: 0, legacy: null };
        };

        const idbLoadArchiveShard = async (db, shardIndex) => {
            const shard = await idbArchiveGet(db, `shard_${shardIndex}`);
            return Array.isArray(shard) ? shard : [];
        };

        const readLegacyArchiveCountFast = async () => {
            try {
                if (typeof DeusProfileStore !== 'undefined' && DeusProfileStore.hasLegacyArchive) {
                    const legacy = await DeusProfileStore.hasLegacyArchive();
                    if (legacy.present) return legacy.count || 0;
                }
                const db = await openImportIdb();
                try {
                    const archiveMeta = await idbLoadArchiveMeta(db);
                    return archiveMeta.count || 0;
                } finally {
                    db.close();
                }
            } catch (e) {
                return 0;
            }
        };

        const resolveArchiveTotalCount = async () => {
            const legacyCount = await readLegacyArchiveCountFast();
            if (typeof DeusProfileStore === 'undefined') return Math.max(legacyCount, dossiers.length, 0);
            const legacy = await DeusProfileStore.hasLegacyArchive();
            if (legacy.present) return Math.max(legacy.count || 0, legacyCount, 0);
            try {
                const actual = await DeusProfileStore.countRecords();
                return Math.max(actual, legacyCount, dossiers.length, 0);
            } catch (e) {
                const meta = await DeusProfileStore.getMeta();
                return Math.max(meta?.count ?? 0, legacyCount, dossiers.length, 0);
            }
        };

        const archiveNeedsLegacyMigration = async () => {
            if (typeof DeusProfileStore === 'undefined') return false;
            try {
                const legacy = await DeusProfileStore.hasLegacyArchive();
                if (legacy.present) return true;
            } catch (e) {
                console.warn('Failed checking legacy archive:', e.message);
            }
            return false;
        };

        const syncArchiveProfileCountFromStore = async () => {
            if (!profileStoreMode || typeof DeusProfileStore === 'undefined') return archiveProfileCount;
            try {
                const legacy = await DeusProfileStore.hasLegacyArchive();
                if (legacy.present) {
                    archiveProfileCount = Math.max(legacy.count || 0, archiveProfileCount);
                    return archiveProfileCount;
                }
            } catch (e) {
                console.warn('Failed syncing legacy profile count:', e.message);
            }
            try {
                const meta = await DeusProfileStore.getMeta();
                const actual = await DeusProfileStore.countRecords();
                archiveProfileCount = actual;
                if (!meta || meta.count !== actual) {
                    await DeusProfileStore.setMeta({
                        version: 3,
                        count: actual,
                        migrated: true,
                        updatedAt: Date.now()
                    });
                }
            } catch (e) {
                console.warn('Profile count sync failed', e);
            }
            return archiveProfileCount;
        };

        const runLegacyMigration = async (onProgress) => {
            const legacyCount = await readLegacyArchiveCountFast();
            archiveBackgroundSync = true;
            setArchiveSyncProgress(0, legacyCount, 'migration');
            updateGridLoadHint(`Upgrading archive to local profile database… 0 / ${legacyCount.toLocaleString()}`);
            const finalCount = await DeusProfileStore.migrateFromLegacy({
                onProgress: (loaded, total) => {
                    const target = total || legacyCount;
                    setArchiveSyncProgress(loaded, target, 'migration');
                    onProgress?.(loaded, target, { partial: true, background: true });
                    updateGridLoadHint(`Upgrading archive… ${loaded.toLocaleString()} / ${target.toLocaleString()} (${getArchiveSyncPercent()}%)`);
                    if (loaded >= PROFILE_STORE_THRESHOLD && !profileStoreMode) {
                        profileStoreMode = true;
                        dossiers = [];
                        stripDeusPersonaFromMemory();
                        archiveLoadState.previewMode = false;
                        scheduleRenderGrid({ force: true });
                    } else if (loaded % 5000 === 0) {
                        schedulePaginationOnlyUpdate();
                    }
                },
                yieldFn: yieldToMainThread
            });
            archiveProfileCount = finalCount;
            profileStoreMode = true;
            dossiers = [];
            stripDeusPersonaFromMemory();
            archiveBackgroundSync = false;
            setArchiveSyncProgress(finalCount, finalCount, 'migration', true);
            archiveLoadState = { loading: false, loaded: finalCount, total: finalCount, previewMode: false };
            invalidateListCaches();
            return finalCount;
        };

        const ensureArchiveFullySynced = (onProgress) => {
            if (archiveSyncPromise) return archiveSyncPromise;
            archiveSyncPromise = (async () => {
                try {
                    if (await archiveNeedsLegacyMigration()) {
                        return await runLegacyMigration(onProgress);
                    }
                    if (profileStoreMode && typeof DeusProfileStore !== 'undefined') {
                        const n = await syncArchiveProfileCountFromStore();
                        setArchiveSyncProgress(n, n, 'idle', true);
                        return n;
                    }
                    return archiveProfileCount;
                } catch (e) {
                    console.warn('Archive sync failed', e);
                    archiveSyncPromise = null;
                    throw e;
                }
            })();
            return archiveSyncPromise;
        };

        const loadLegacyTailPreview = async () => {
            const db = await openImportIdb();
            try {
                const archiveMeta = await idbLoadArchiveMeta(db);
                if (!archiveMeta.count) return 0;
                if (archiveMeta.sharded) {
                    const lastShardIdx = Math.max(0, archiveMeta.shards - 1);
                    const lastShard = await idbLoadArchiveShard(db, lastShardIdx);
                    const previewCount = Math.min(lastShard.length, Math.max(docsPageSize + 8, LOAD_TAIL_PREVIEW_COUNT));
                    const previewStart = Math.max(0, lastShard.length - previewCount);
                    dossiers = [];
                    for (let j = previewStart; j < lastShard.length; j++) {
                        dossiers.push(migrateDossier(lastShard[j]));
                    }
                    stripDeusPersonaFromMemory();
                    invalidateListCaches();
                    return archiveMeta.count;
                }
                if (Array.isArray(archiveMeta.legacy) && archiveMeta.legacy.length) {
                    const raw = archiveMeta.legacy;
                    const end = Math.min(raw.length, Math.max(docsPageSize + 8, LOAD_FIRST_PAINT_MIN));
                    dossiers = raw.slice(0, end).map(migrateDossier);
                    stripDeusPersonaFromMemory();
                    invalidateListCaches();
                    return raw.length;
                }
                return archiveMeta.count;
            } finally {
                db.close();
            }
        };

        /** Instant boot for mega archives — never scans all records; paints UI immediately. */
        const bootArchiveInstant = async () => {
            if (archiveInstantBootDone) return;
            archiveInstantBootDone = true;

            let storeCount = 0;
            let storeReady = false;
            let legacyCount = 0;

            if (typeof DeusProfileStore !== 'undefined') {
                try {
                    await DeusProfileStore.openDb();
                    const meta = await DeusProfileStore.getMeta();
                    if (meta?.count != null) storeCount = meta.count;
                    storeReady = await DeusProfileStore.hasAny();
                } catch (e) {
                    console.warn('DeusProfileStore boot failed', e);
                }
            }

            try {
                legacyCount = await readLegacyArchiveCountFast();
            } catch (e) {
                console.warn('Legacy archive read failed', e);
            }
            const totalEstimate = Math.max(storeCount, legacyCount);

            if (storeReady) {
                profileStoreMode = true;
                archiveProfileCount = totalEstimate;
                dossiers = [];
                stripDeusPersonaFromMemory();
                const needsMigration = await archiveNeedsLegacyMigration();
                if (needsMigration) {
                    archiveBackgroundSync = true;
                }
                archiveLoadState = {
                    loading: needsMigration,
                    loaded: storeCount || dossiers.length,
                    total: totalEstimate,
                    previewMode: false
                };
                return totalEstimate;
            }

            if (legacyCount >= PROFILE_STORE_THRESHOLD) {
                archiveBackgroundSync = true;
                profileStoreMode = false;
                archiveProfileCount = legacyCount;
                dossiers = [];
                stripDeusPersonaFromMemory();
                archiveLoadState = {
                    loading: true,
                    loaded: 0,
                    total: legacyCount,
                    previewMode: false
                };
                return legacyCount;
            }

            if (legacyCount > 0) {
                await loadLegacyTailPreview();
                archiveProfileCount = legacyCount;
                archiveLoadState = {
                    loading: false,
                    loaded: dossiers.length,
                    total: legacyCount,
                    previewMode: false
                };
                return legacyCount;
            }

            stripDeusPersonaFromMemory();
            archiveProfileCount = dossiers.length;
            archiveLoadState = { loading: false, loaded: dossiers.length, total: dossiers.length, previewMode: false };
            return dossiers.length;
        };

        const repairArchiveCountInBackground = () => {
            syncArchiveProfileCountFromStore().then((n) => {
                if (docsView === 'grid' && n) scheduleRenderGrid({ force: true });
            }).catch(() => {});
        };

        const loadData = async (onProgress) => {
            let db = null;
            const report = (loadedCount, total, state = {}) => {
                const loading = profileStoreMode
                    ? !!(state.background && !state.done)
                    : !state.done;
                archiveLoadState = {
                    loading,
                    loaded: loadedCount,
                    total: total || loadedCount,
                    previewMode: state.previewMode ?? archiveLoadState.previewMode ?? false
                };
                onProgress?.(loadedCount, total || loadedCount, state);
            };

            const activateProfileStoreMode = async (count, storeMeta) => {
                profileStoreMode = true;
                archiveProfileCount = count;
                profileWorkingSet.clear();
                dossiers = [];
                await removeDeusPersonaFromArchive();
                invalidateListCaches();
                metaBuildPromise = null;
                filterIndexPromise = null;
                filterIndexCache = null;
                if (storeMeta?.migrated && typeof DeusProfileStore.clearLegacyArchive === 'function') {
                    DeusProfileStore.clearLegacyArchive().catch(() => {});
                }
                report(count, count, { done: true, firstPaint: true, previewMode: false, profileStore: true });
            };

            try {
                if (archiveInstantBootDone && profileStoreMode && !archiveBackgroundSync) {
                    if (!(await archiveNeedsLegacyMigration())) {
                        archiveProfileCount = await resolveArchiveTotalCount();
                        report(archiveProfileCount, archiveProfileCount, { done: true });
                        repairArchiveCountInBackground();
                        return;
                    }
                    archiveBackgroundSync = true;
                }

                if (typeof DeusProfileStore !== 'undefined') {
                    await DeusProfileStore.openDb();
                    const storeMeta = await DeusProfileStore.getMeta();
                    const legacyCount = await readLegacyArchiveCountFast();
                    const needsMigration = await archiveNeedsLegacyMigration();

                    if (needsMigration) {
                        const finalCount = await ensureArchiveFullySynced(onProgress);
                        await activateProfileStoreMode(finalCount, { migrated: true });
                        if (archiveGridPainted) scheduleRenderGrid({ force: true });
                        return;
                    }

                    let storeCount = storeMeta?.count ?? 0;
                    if (!storeCount && await DeusProfileStore.hasAny()) {
                        storeCount = await DeusProfileStore.countRecords();
                    }
                    if (storeCount <= 0 && legacyCount > 0) {
                        db = await openImportIdb();
                        const archiveMeta = await idbLoadArchiveMeta(db);
                        if (archiveMeta.count > 0) {
                            const finalCount = await ensureArchiveFullySynced(onProgress);
                            await activateProfileStoreMode(finalCount, { migrated: true });
                            if (archiveGridPainted) scheduleRenderGrid({ force: true });
                            return;
                        }
                    }
                    if (storeCount >= PROFILE_STORE_THRESHOLD || (await DeusProfileStore.hasAny())) {
                        const total = Math.max(storeCount, legacyCount);
                        await activateProfileStoreMode(total, storeMeta?.migrated ? storeMeta : { migrated: true });
                        archiveProfileCount = total;
                        archiveBackgroundSync = false;
                        archiveLoadState.loading = false;
                        repairArchiveCountInBackground();
                        if (archiveGridPainted) scheduleRenderGrid({ force: true });
                        return;
                    }
                    if (storeCount > 0 && storeCount < PROFILE_STORE_THRESHOLD) {
                        if (profileStoreMode) {
                            archiveProfileCount = storeCount;
                            archiveBackgroundSync = false;
                            archiveLoadState.loading = false;
                            if (archiveGridPainted) scheduleRenderGrid({ force: true });
                            return;
                        }
                        const all = [];
                        await DeusProfileStore.iterate((doc) => {
                            all.push(migrateDossier(doc));
                            return true;
                        }, { yieldFn: yieldToMainThread });
                        dossiers = all.filter(d => d.id !== DEUS_PERSONA_ID);
                        profileStoreMode = false;
                        archiveProfileCount = dossiers.length;
                        invalidateListCaches();
                        metaBuildPromise = null;
                        report(dossiers.length, dossiers.length, { done: true, firstPaint: true, previewMode: false });
                        return;
                    }
                }

                db = await openImportIdb();
                const archiveMeta = await idbLoadArchiveMeta(db);

                if (archiveMeta.sharded && archiveMeta.count > LOAD_FIRST_PAINT_MIN) {
                    if (typeof DeusProfileStore !== 'undefined') {
                        const finalCount = await ensureArchiveFullySynced(onProgress);
                        await activateProfileStoreMode(finalCount, { migrated: true });
                        return;
                    }

                    const total = archiveMeta.count;
                    if (total >= PROFILE_STORE_THRESHOLD) {
                        archiveProfileCount = total;
                        archiveBackgroundSync = true;
                        dossiers = [];
                        stripDeusPersonaFromMemory();
                        invalidateListCaches();
                        report(0, total, { firstPaint: true, previewMode: false, background: true });
                        const finalCount = await ensureArchiveFullySynced(onProgress);
                        await activateProfileStoreMode(finalCount, { migrated: true });
                        return;
                    }

                    const lastShardIdx = Math.max(0, archiveMeta.shards - 1);
                    const lastShard = await idbLoadArchiveShard(db, lastShardIdx);
                    const previewCount = Math.min(lastShard.length, Math.max(docsPageSize + 8, LOAD_TAIL_PREVIEW_COUNT));
                    const previewStart = Math.max(0, lastShard.length - previewCount);

                    dossiers = [];
                    for (let j = previewStart; j < lastShard.length; j++) {
                        dossiers.push(migrateDossier(lastShard[j]));
                    }
                    stripDeusPersonaFromMemory();
                    invalidateListCaches();
                    metaBuildPromise = null;
                    report(previewCount, total, { firstPaint: true, previewMode: true });
                    await yieldToMainThread();

                    const fullDossiers = [];
                    for (let s = 0; s < archiveMeta.shards; s++) {
                        const shard = s === lastShardIdx ? lastShard : await idbLoadArchiveShard(db, s);
                        for (let i = 0; i < shard.length; i += LOAD_MIGRATE_CHUNK) {
                            const end = Math.min(i + LOAD_MIGRATE_CHUNK, shard.length);
                            for (let j = i; j < end; j++) fullDossiers.push(migrateDossier(shard[j]));
                            report(fullDossiers.length, total, { partial: true, previewMode: true });
                            await yieldToMainThread();
                        }
                    }

                    dossiers = fullDossiers;
                    stripDeusPersonaFromMemory();
                    invalidateListCaches();
                    metaBuildPromise = null;
                    report(fullDossiers.length, total, { done: true, previewMode: false });
                    return;
                }

                let raw = archiveMeta.legacy;
                if (!raw && archiveMeta.sharded) {
                    raw = [];
                    for (let s = 0; s < archiveMeta.shards; s++) {
                        const shard = await idbLoadArchiveShard(db, s);
                        if (shard.length) raw.push(...shard);
                        if (s % 2 === 1) await yieldToMainThread();
                    }
                }
                if (!raw) {
                    const legacy = localStorage.getItem('deus_docs_data');
                    if (legacy) {
                        try { raw = JSON.parse(legacy); } catch (e) { raw = []; }
                    }
                }
                raw = raw || [];
                dossiers = [];

                if (!raw.length) {
                    stripDeusPersonaFromMemory();
                    invalidateListCaches();
                    metaBuildPromise = null;
                    saveData().catch(() => {});
                    report(dossiers.length, dossiers.length, { done: true, firstPaint: true, previewMode: false });
                    return;
                }

                const firstSliceEnd = Math.min(raw.length, Math.max(docsPageSize + 8, LOAD_FIRST_PAINT_MIN));
                for (let j = 0; j < firstSliceEnd; j++) {
                    dossiers.push(migrateDossier(raw[j]));
                }
                stripDeusPersonaFromMemory();
                invalidateListCaches();
                metaBuildPromise = null;
                report(firstSliceEnd, raw.length, { firstPaint: true, previewMode: false });
                await yieldToMainThread();

                if (firstSliceEnd >= raw.length) {
                    report(raw.length, raw.length, { done: true, previewMode: false });
                    return;
                }

                for (let i = firstSliceEnd; i < raw.length; i += LOAD_MIGRATE_CHUNK) {
                    const end = Math.min(i + LOAD_MIGRATE_CHUNK, raw.length);
                    for (let j = i; j < end; j++) dossiers.push(migrateDossier(raw[j]));
                    report(end, raw.length, { partial: true, previewMode: false });
                    await yieldToMainThread();
                }
                report(raw.length, raw.length, { done: true, previewMode: false });

                if (raw.some?.(d => d?.dbSource?.row)) {
                    setTimeout(() => saveData().catch(() => {}), 100);
                }
            } catch (e) {
                console.warn('Archive load failed', e);
                if (!dossiers.length) {
                    stripDeusPersonaFromMemory();
                    report(dossiers.length, dossiers.length, { done: true, firstPaint: true, previewMode: false });
                }
            } finally {
                db?.close();
            }
        };

        const purgeImportedDossiers = async () => {
            dossiers = [];
            profileStoreMode = false;
            archiveProfileCount = 0;
            profileWorkingSet.clear();
            profileStorePending = [];
            invalidateArchiveSourceStatsCache();
            if (typeof DeusProfileStore !== 'undefined') {
                await DeusProfileStore.clearAll();
            }
            try { localStorage.removeItem('deus_docs_data'); } catch (e) { /* ignore */ }
            await saveData();
        };

        const compactDossierForStorage = (d) => {
            const copy = { ...d };
            if (copy.dbSource) {
                copy.dbSource = {
                    fileName: copy.dbSource.fileName,
                    format: copy.dbSource.format,
                    formatLabel: copy.dbSource.formatLabel,
                    table: copy.dbSource.table,
                    unmapped: copy.dbSource.unmapped || {},
                    row: compactDbRow(copy.dbSource.row || {}),
                    rawLine: copy.dbSource.rawLine || copy.dbSource.row?._rawLine || copy.dbSource.unmapped?._rawLine || undefined,
                    sources: copy.dbSource.sources || []
                };
            }
            if (copy.searchText && String(copy.searchText).length > 900) {
                copy.searchText = String(copy.searchText).slice(0, 900);
            }
            if (Array.isArray(copy.customFields) && copy.customFields.length > 80) {
                copy.customFields = copy.customFields.slice(0, 80);
            }
            return copy;
        };

        const saveData = async ({ idbOnly = false } = {}) => {
            if (profileStoreMode && typeof DeusProfileStore !== 'undefined') {
                await flushProfileStorePending(true);
                const batch = [...profileWorkingSet.values()].map(compactDossierForStorage);
                if (batch.length) await DeusProfileStore.putBatch(batch);
                await DeusProfileStore.setMeta({ version: 3, count: archiveProfileCount, updatedAt: Date.now() });
                return;
            }
            const n = dossiers.length;
            if (!n) return;
            try {
                if (n > DOCS_ARCHIVE_SHARD_SIZE) {
                    await idbSaveDossiersSharded(dossiers);
                } else {
                    const payload = dossiers.map(compactDossierForStorage);
                    await idbSaveDossiers(payload);
                    if (!idbOnly) {
                        try {
                            localStorage.setItem('deus_docs_data', JSON.stringify(payload));
                        } catch (e) {
                            console.warn('localStorage quota exceeded — archive saved to IndexedDB only', e);
                        }
                    }
                    return;
                }
            } catch (e) {
                console.warn('IndexedDB save failed', e);
            }
            if (idbOnly || n > DOCS_ARCHIVE_SHARD_SIZE) return;
            try {
                localStorage.setItem('deus_docs_data', JSON.stringify(dossiers.map(compactDossierForStorage)));
            } catch (e) {
                console.warn('localStorage quota exceeded — archive saved to IndexedDB only', e);
            }
        };

        const scheduleSaveData = ({ idbOnly = false } = {}) => {
            if (saveDataTimer) clearTimeout(saveDataTimer);
            saveDataTimer = setTimeout(async () => {
                saveDataTimer = null;
                if (saveDataInFlight) await saveDataInFlight;
                saveDataInFlight = saveData({ idbOnly }).finally(() => { saveDataInFlight = null; });
                await saveDataInFlight;
            }, idbOnly ? 800 : 1500);
        };

        const flushSaveData = async ({ idbOnly = false } = {}) => {
            if (saveDataTimer) {
                clearTimeout(saveDataTimer);
                saveDataTimer = null;
            }
            if (saveDataInFlight) await saveDataInFlight;
            saveDataInFlight = saveData({ idbOnly }).finally(() => { saveDataInFlight = null; });
            await saveDataInFlight;
        };

        // ── AI Database Import ──────────────────────────────────────────────
        const IMPORT_JOB_KEY = 'deus_docs_import_job';
        const ANALYSIS_JOB_KEY = 'deus_docs_import_analysis';
        const IMPORT_RUNNER_LOCK_KEY = 'deus_docs_import_runner_lock';
        const IS_BACKGROUND_IMPORT = new URLSearchParams(location.search).get('background') === '1';
        const IMPORT_IDB_NAME = 'deus_docs_import';
        const IMPORT_IDB_VERSION = 4;
        const IMPORT_IDB_STORE = 'files';
        const DOCS_ARCHIVE_STORE = 'archive';
        const PROFILES_STORE = 'profiles';
        const DOCS_ARCHIVE_KEY = 'dossiers';
        const DOCS_ARCHIVE_META_KEY = 'dossiers_meta';
        const DOCS_ARCHIVE_SHARD_SIZE = 8000;
        const IMPORT_FAST_CUSTOM_FIELD_CAP = 48;
        const IMPORT_FILE_STORE_MAX = 512 * 1024 * 1024;
        const IMPORT_CHUNK_BYTES_BASE = 12 * 1024;
        const IMPORT_SAVE_EVERY_CHUNKS = 400;
        const IMPORT_JOB_SAVE_EVERY = 25;
        const IMPORT_UI_EVERY_CHUNKS = 4;
        const IMPORT_YIELD_EVERY_CHUNKS = 4;
        const IMPORT_YIELD_EVERY_CHUNKS_TURBO = 20;
        const IMPORT_CHUNK_MAX_RETRIES = 3;
        const IMPORT_RECORD_CHUNK_LIMIT = 250000;
        const SQLITE_IMPORT_MAX_SIZE = 2000 * 1024 * 1024; // 2 GB browser limit
        const STRUCTURED_IMPORT_MAX_SIZE = 120 * 1024 * 1024; // 120 MB safe file size for JSON/SQL dump imports
        let saveDataTimer = null;
        let saveDataInFlight = null;
        let lastImportArchiveUiCount = 0;

        const importState = {
            running: false,
            paused: false,
            stopped: false,
            abortController: null,
            jobId: null,
            totalChunks: 0,
            currentChunk: 0,
            chunkByteSize: IMPORT_CHUNK_BYTES_BASE,
            fileName: '',
            fileSize: 0,
            fileLastModified: 0,
            bytesProcessed: 0,
            recordsFound: 0,
            recordsCreated: 0,
            recordsMerged: 0,
            phase: 'idle',
            storedInIdb: false,
            fileFormat: 'text',
            formatLabel: 'Text',
            importMode: 'text',
            pipelineMeta: null,
            schemaMapping: null,
            schemaConfig: null,
            importDetected: null,
            patternGate: null,
            sessionFile: null,
            pendingImportSamples: null,
            analysisProgress: 0,
            analysisLabel: '',
            analysisJobId: null,
            analysisResumeStage: 'start',
            analysisStoredInIdb: false,
            analysisFileReuseImportId: null,
            linkedAnalysisImportJobId: null,
            analysisAbortController: null,
            statusMessage: ''
        };

        let lastAnalysisStatusLabel = '';
        let lastImportStatusMessage = '';
        let lastImportStatsMessage = '';
        let importStatusLineFront = 'A';
        let importStatusAnimating = false;
        let importStatusQueuedText = null;
        let importStatusQueuedOpts = null;
        let runnerLockTimer = null;

        const getRunnerLock = () => {
            try { return JSON.parse(localStorage.getItem(IMPORT_RUNNER_LOCK_KEY) || 'null'); } catch (e) { return null; }
        };

        const setRunnerLock = (holder) => {
            try {
                localStorage.setItem(IMPORT_RUNNER_LOCK_KEY, JSON.stringify({ holder, at: Date.now() }));
            } catch (e) { /* ignore */ }
        };

        const clearRunnerLock = (holder) => {
            const lock = getRunnerLock();
            if (!lock) return;
            if (!holder || lock.holder === holder) {
                localStorage.removeItem(IMPORT_RUNNER_LOCK_KEY);
            }
        };

        const isRunnerLockStale = (lock) => !lock || (Date.now() - (lock.at || 0)) > 12000;

        const canClaimImportRunner = () => {
            const holder = IS_BACKGROUND_IMPORT ? 'background' : 'foreground';
            const lock = getRunnerLock();
            if (isRunnerLockStale(lock)) return true;
            return lock.holder === holder;
        };

        const recoverStaleImportRunningFlag = () => {
            if (!importState.running) return false;
            const lock = getRunnerLock();
            const holder = IS_BACKGROUND_IMPORT ? 'background' : 'foreground';
            if (!isRunnerLockStale(lock) && lock?.holder === holder) return false;
            importState.running = false;
            stopRunnerLockHeartbeat();
            return true;
        };

        const repairImportRunnerOnLoad = () => {
            const lock = getRunnerLock();
            if (isRunnerLockStale(lock)) clearRunnerLock();
            recoverStaleImportRunningFlag();
        };

        const ensureImportRunnerClaimForResume = () => {
            if (canClaimImportRunner()) {
                if (!IS_BACKGROUND_IMPORT) claimForegroundImportRunner();
                return true;
            }
            if (isRunnerLockStale(getRunnerLock())) {
                clearRunnerLock();
                if (!IS_BACKGROUND_IMPORT) claimForegroundImportRunner();
                return true;
            }
            return false;
        };

        const startRunnerLockHeartbeat = () => {
            const holder = IS_BACKGROUND_IMPORT ? 'background' : 'foreground';
            setRunnerLock(holder);
            if (runnerLockTimer) clearInterval(runnerLockTimer);
            runnerLockTimer = setInterval(() => {
                if (importState.running || importState.phase === 'analyzing') {
                    setRunnerLock(holder);
                } else {
                    stopRunnerLockHeartbeat();
                }
            }, 3000);
        };

        const stopRunnerLockHeartbeat = () => {
            if (runnerLockTimer) {
                clearInterval(runnerLockTimer);
                runnerLockTimer = null;
            }
            clearRunnerLock(IS_BACKGROUND_IMPORT ? 'background' : 'foreground');
        };

        const claimForegroundImportRunner = () => {
            if (IS_BACKGROUND_IMPORT) return;
            clearRunnerLock('background');
            setRunnerLock('foreground');
        };

        const isImportWorkflowDismissed = () => importState.phase === 'idle';

        const abortImportLoopIfClosed = () => {
            if (isImportWorkflowDismissed()) {
                importState.running = false;
                return true;
            }
            return false;
        };

        const yieldImportRunnerIfLost = () => {
            if (isImportWorkflowDismissed()) return true;
            if (canClaimImportRunner()) return false;
            importState.running = false;
            importState.paused = true;
            if (importState.phase === 'extracting' || importState.phase === 'awaiting_pattern_config') {
                importState.phase = importState.storedInIdb ? 'paused' : 'awaiting_file';
            }
            importState.abortController?.abort();
            importState.analysisAbortController?.abort();
            saveImportJob();
            if (importState.phase === 'analyzing') saveAnalysisJob();
            stopRunnerLockHeartbeat();
            return true;
        };

        window.addEventListener('storage', (e) => {
            if (e.key !== IMPORT_RUNNER_LOCK_KEY || !IS_BACKGROUND_IMPORT) return;
            const lock = getRunnerLock();
            if (lock?.holder === 'foreground' && (importState.running || importState.phase === 'analyzing')) {
                yieldImportRunnerIfLost();
            }
        });

        const isBackgroundRunnerActive = () => {
            if (IS_BACKGROUND_IMPORT) return false;
            const lock = getRunnerLock();
            return !isRunnerLockStale(lock) && lock?.holder === 'background';
        };

        let importUiPollTimer = null;

        const stopImportUiPoll = () => {
            if (importUiPollTimer) {
                clearInterval(importUiPollTimer);
                importUiPollTimer = null;
            }
        };

        const startImportUiPollFromBackground = () => {
            stopImportUiPoll();
            importUiPollTimer = setInterval(() => {
                if (isImportWorkflowDismissed()) {
                    stopImportUiPoll();
                    return;
                }
                if (isBackgroundRunnerActive()) {
                    const job = loadImportJob();
                    if (job && !importState.running) {
                        applyImportJobToState(job);
                        updateImportUi();
                    }
                    return;
                }
                stopImportUiPoll();
                if (hasActiveImportOrAnalysisJob() && !importState.running) {
                    claimForegroundImportRunner();
                    restoreImportWorkflowUi({ autoResume: true });
                }
            }, 1200);
        };

        window.addEventListener('storage', (e) => {
            if (IS_BACKGROUND_IMPORT) return;
            if (e.key === IMPORT_JOB_KEY) {
                const job = loadImportJob();
                if (job && !isImportWorkflowDismissed() && !importState.running) {
                    applyImportJobToState(job);
                    updateImportUi();
                }
            }
            if (e.key === 'deus_import_completed_at') {
                stopImportUiPoll();
                if (!loadImportJob() && !isImportWorkflowDismissed()) {
                    importState.phase = 'done';
                    importState.running = false;
                    importState.statusMessage = importState.statusMessage || 'Task completed — import finished successfully.';
                    updateImportUi();
                    showImportTaskCompletionNotice(importState.statusMessage);
                }
            }
        });

        const persistImportOnPageLeave = () => {
            if (isImportWorkflowDismissed()) return;
            const activeImport = importState.running
                || importState.phase === 'extracting'
                || importState.phase === 'awaiting_pattern_config';
            const activeAnalysis = importState.phase === 'analyzing';

            if (!activeImport && !activeAnalysis) return;

            // Release foreground runner only — keep job in-flight for background handoff.
            importState.running = false;
            importState.paused = false;

            if (activeImport) {
                if (importState.sessionFile && importState.jobId && !importState.storedInIdb) {
                    const file = importState.sessionFile;
                    const jobId = importState.jobId;
                    idbPutFile(jobId, file).then(() => {
                        try {
                            const raw = localStorage.getItem(IMPORT_JOB_KEY);
                            if (!raw) return;
                            const j = JSON.parse(raw);
                            j.storedInIdb = true;
                            localStorage.setItem(IMPORT_JOB_KEY, JSON.stringify(j));
                        } catch (err) { /* ignore */ }
                    }).catch(() => {});
                }
                saveImportJob();
            }

            if (activeAnalysis) {
                saveAnalysisJob();
            }

            clearRunnerLock(IS_BACKGROUND_IMPORT ? 'background' : 'foreground');
            try { localStorage.setItem('deus_import_background_requested', String(Date.now())); } catch (e) { /* ignore */ }
        };

        const getImportStatusLines = () => ({
            viewport: document.getElementById('importStatus'),
            lineA: document.getElementById('importStatusLineA'),
            lineB: document.getElementById('importStatusLineB')
        });

        const isNumericStatusTick = (prev, next) => {
            if (!prev || !next) return false;
            const normalize = (s) => String(s).replace(/[\d,.]+/g, 'N').replace(/\s+/g, ' ').trim();
            return normalize(prev) === normalize(next);
        };

        const applyImportStatusActiveState = (viewport, active) => {
            if (!viewport) return;
            viewport.classList.toggle('is-active', !!active);
        };

        const crossfadeImportStatusText = (text, opts = {}) => {
            const { lineA, lineB, viewport } = getImportStatusLines();
            if (!viewport || !lineA || !lineB) return;

            const animate = opts.animate !== false;
            const numericTick = isNumericStatusTick(lastImportStatusMessage, text);
            const current = importStatusLineFront === 'A' ? lineA : lineB;
            const next = importStatusLineFront === 'A' ? lineB : lineA;

            viewport.classList.remove('hidden');
            importState.statusMessage = text;

            if (!animate || numericTick) {
                current.textContent = text;
                current.classList.add('is-current');
                current.classList.remove('is-exiting');
                next.classList.remove('is-current', 'is-exiting');
                next.textContent = '';
                lastImportStatusMessage = text;
                applyImportStatusActiveState(viewport, opts.active);
                return;
            }

            if (!lastImportStatusMessage) {
                current.textContent = text;
                current.classList.add('is-current');
                current.classList.remove('is-exiting');
                next.classList.remove('is-current', 'is-exiting');
                lastImportStatusMessage = text;
                applyImportStatusActiveState(viewport, opts.active);
                return;
            }

            if (importStatusAnimating) {
                importStatusQueuedText = text;
                importStatusQueuedOpts = opts;
                return;
            }

            importStatusAnimating = true;
            current.classList.remove('is-current');
            current.classList.add('is-exiting');
            next.textContent = text;
            next.classList.remove('is-exiting');

            const finishSwap = () => {
                current.classList.remove('is-exiting');
                next.classList.add('is-current');
                importStatusLineFront = importStatusLineFront === 'A' ? 'B' : 'A';
                lastImportStatusMessage = text;
                importStatusAnimating = false;
                applyImportStatusActiveState(viewport, opts.active);
                if (importStatusQueuedText && importStatusQueuedText !== lastImportStatusMessage) {
                    const queued = importStatusQueuedText;
                    const queuedOpts = importStatusQueuedOpts || {};
                    importStatusQueuedText = null;
                    importStatusQueuedOpts = null;
                    crossfadeImportStatusText(queued, queuedOpts);
                }
            };

            let finished = false;
            const done = () => {
                if (finished) return;
                finished = true;
                current.removeEventListener('transitionend', onExit);
                clearTimeout(fallbackTimer);
                requestAnimationFrame(() => requestAnimationFrame(finishSwap));
            };
            const onExit = (e) => {
                if (e.propertyName === 'opacity') done();
            };
            current.addEventListener('transitionend', onExit);
            const fallbackTimer = setTimeout(done, 620);
            requestAnimationFrame(() => next.classList.add('is-current'));
        };

        const setImportStatusMessage = (label, { animate = true, active = null } = {}) => {
            const text = String(label || '').trim();
            if (!text) return;
            const pulse = active != null
                ? active
                : (importState.running || importState.phase === 'analyzing');
            if (text === lastImportStatusMessage) {
                applyImportStatusActiveState(getImportStatusLines().viewport, pulse);
                return;
            }
            crossfadeImportStatusText(text, { animate, active: pulse });
        };

        const setImportStatsText = (text, { animate = true } = {}) => {
            const stats = document.getElementById('importStats');
            if (!stats) return;
            const next = String(text || '—');
            if (next === lastImportStatsMessage) return;
            const numericTick = isNumericStatusTick(lastImportStatsMessage, next);
            if (animate && !numericTick) {
                stats.classList.add('is-updating');
                requestAnimationFrame(() => {
                    stats.textContent = next;
                    lastImportStatsMessage = next;
                    requestAnimationFrame(() => stats.classList.remove('is-updating'));
                });
            } else {
                stats.textContent = next;
                lastImportStatsMessage = next;
            }
        };

        const setAnalysisStatusLabel = (label, { animate = true } = {}) => {
            const text = label || importState.analysisLabel || '';
            if (!text) return;
            importState.analysisLabel = text;
            const spinner = document.getElementById('importAnalysisSpinner');
            if (spinner) spinner.title = text;

            const inAnalysisUi = importState.phase === 'analyzing'
                || importState.phase === 'awaiting_config'
                || importState.phase === 'awaiting_pattern_config'
                || importState.phase === 'awaiting_analysis_file'
                || isImportPatternConfigPending();
            if (inAnalysisUi) {
                const pct = importState.analysisProgress ?? 0;
                const short = text.length > 44 ? `${text.slice(0, 41)}…` : text;
                const statsText = importState.phase === 'awaiting_pattern_config' || isImportPatternConfigPending()
                    ? (importState.phase === 'awaiting_config' && !isImportPatternConfigPending()
                        ? `Ready · ${short}`
                        : `Pattern · ${short}`)
                    : `${pct}% · ${short}`;
                setImportStatsText(statsText, { animate: importState.phase === 'analyzing' && animate });
                document.getElementById('importStatus')?.classList.add('hidden');
                return;
            }

            setImportStatusMessage(text, { animate, active: importState.phase === 'analyzing' });
        };

        window.openImportConfigFromBar = async () => {
            const patternPending = isImportPatternConfigPending();
            if (!patternPending && importState.phase !== 'awaiting_config') return;
            if (!importConfigState.schema?.fields?.length) return;
            if (!importConfigState.file) {
                const file = importConfigState.file
                    || importState.sessionFile
                    || await resolveAnalysisFile(loadAnalysisJob());
                if (file) {
                    importConfigState.file = file;
                    importState.sessionFile = file;
                }
            }
            showImportConfigOverlay(true);
            renderImportConfigUi();
        };

        const isImportPatternConfigPending = () => {
            return importState.phase === 'awaiting_pattern_config'
                || ((importState.phase === 'awaiting_config' || importState.phase === 'awaiting_pattern_config')
                    && (importConfigState.mode === 'mid_import' || importConfigState.mode === 'pattern')
                    && !!importConfigState.schema?.fields?.length);
        };

        window.savePatternAndContinueFromBar = async () => {
            if (isImportPatternConfigPending()) {
                if (!importConfigState.schema?.fields?.length) {
                    await openImportConfigFromBar();
                    return;
                }
                const overlayOpen = !document.getElementById('importConfigOverlay')?.classList.contains('hidden');
                if (overlayOpen) {
                    await confirmImportConfiguration();
                    return;
                }
                if (importConfigState.mode === 'mid_import' || importConfigState.mode === 'pattern') {
                    await confirmImportConfiguration();
                    return;
                }
                await openImportConfigFromBar();
                return;
            }
            await openImportConfigFromBar();
        };

        const promptReattachFile = (job) => {
            const file = job?.fileName || importState.fileName || 'the same database file';
            setImportStatusMessage(
                `Import paused — select ${file} again (Re-attach file or + Import database). Import will resume automatically.`,
                { animate: false, active: false }
            );
        };

        const resumeImportWithFile = async (file, pendingJob = null) => {
            const job = pendingJob || loadImportJob();
            if (!job || job.stopped || job.phase === 'done') return false;
            if (!filesMatchJob(file, job)) return false;
            recoverStaleImportRunningFlag();
            if (importState.running) {
                setImportStatusMessage('Import is already running…', { animate: false, active: true });
                return false;
            }
            if (!ensureImportRunnerClaimForResume()) {
                setImportStatusMessage('Import is running in another tab — close it or wait a few seconds, then press Resume.', { animate: false, active: false });
                return false;
            }

            applyImportJobToState(job);
            importState.sessionFile = file;
            importState.paused = false;
            importState.stopped = false;
            importState.phase = 'extracting';
            importState.pipelineMeta = repairImportPipelineMeta(file, importState.pipelineMeta);
            await ensureImportFileCached(file, job.id || importState.jobId);

            const progress = getImportResumeProgress(job);
            const fileName = job.fileName || file.name;
            if (progress.rowsDone > 0 && progress.rowsTotal) {
                setImportStatusMessage(
                    `File matched — resuming ${fileName} from row ${Number(progress.rowsDone).toLocaleString()} of ${Number(progress.rowsTotal).toLocaleString()}…`,
                    { active: true }
                );
            } else if ((progress.batch ?? 0) > 0) {
                setImportStatusMessage(
                    `File matched — resuming ${fileName} from batch ${Number(progress.batch) + 1} of ${job.totalChunks || '?'}…`,
                    { active: true }
                );
            } else {
                setImportStatusMessage(`File matched — starting import of ${fileName}…`, { active: true });
            }

            setImportBarVisible(true);
            document.getElementById('importBar')?.classList.remove('minimized', 'done', 'stopped', 'error', 'awaiting_file');
            updateImportUi();
            await yieldToMainThread();

            const startBatch = job.currentChunk || 0;
            const detected = getImportDetectedFromJob(job);
            await beginImportWithFile(file, job, startBatch, detected);
            return true;
        };

        const normalizeInterruptedImportJob = () => {
            recoverStaleImportRunningFlag();
            if (importState.running) return;
            if (importState.phase === 'done' || importState.phase === 'stopped' || importState.phase === 'idle') return;
            // Another tab owns a live import — foreground should poll, not mark paused.
            if (!IS_BACKGROUND_IMPORT && isBackgroundRunnerActive()
                && (importState.phase === 'extracting' || importState.phase === 'awaiting_pattern_config')) {
                return;
            }
            if (importState.phase === 'extracting' || importState.phase === 'awaiting_pattern_config' || importState.phase === 'error') {
                importState.phase = importState.storedInIdb ? 'paused' : 'awaiting_file';
                importState.paused = true;
                saveImportJob();
            }
        };

        const getImportDetectedFromJob = (job) => {
            if (job?.schemaMapping || importState.schemaMapping) {
                return {
                    format: 'schema',
                    label: job?.formatLabel || importState.formatLabel || 'Schema-mapped database',
                    importMode: 'schema'
                };
            }
            return {
                format: job?.fileFormat || importState.fileFormat || 'text',
                label: job?.formatLabel || importState.formatLabel || 'Text',
                importMode: job?.importMode || importState.importMode || 'text'
            };
        };

        const repairImportPipelineMeta = (file, meta = null) => {
            if (!meta) return null;
            const repaired = { ...meta };
            const fileSize = file?.size || importState.fileSize || 0;
            const rowsImported = importState.recordsFound || importState.recordsCreated || importState.recordsMerged || 0;

            if (importState.schemaMapping || repaired.schema || repaired.schemaStreamState) {
                if (repaired.textStreamState && !repaired.schemaStreamState) {
                    delete repaired.textStreamState;
                    delete repaired.mega;
                }
                const stream = repaired.schemaStreamState ? { ...repaired.schemaStreamState } : null;
                if (stream) {
                    const atEof = fileSize > 0 && (stream.fileBytePos || 0) >= fileSize && !stream.partial;
                    const rowsDone = stream.rowsDone || repaired.rowOffset || 0;
                    if (atEof && rowsImported === 0 && rowsDone === 0) {
                        repaired.schemaStreamState = { fileBytePos: 0, partial: '', batchNum: 0, rowsDone: 0 };
                        repaired.rowOffset = 0;
                    } else {
                        repaired.schemaStreamState = stream;
                        repaired.rowOffset = rowsDone;
                    }
                }
            }
            return repaired;
        };

        const getImportResumeProgress = (job) => {
            const j = job || importState;
            const meta = j?.pipelineMeta || importState.pipelineMeta || {};
            const rowsTotal = meta.rowsTotal || meta.totalRows || 0;
            const schemaRowsDone = meta.schemaStreamState?.rowsDone ?? meta.rowOffset;
            if (schemaRowsDone != null && rowsTotal) {
                return { rowsDone: schemaRowsDone, rowsTotal };
            }
            const cursorRows = meta.cursors?.reduce((s, c) => s + (c.rowsDone || 0), 0);
            if (rowsTotal && cursorRows != null) {
                return { rowsDone: cursorRows, rowsTotal };
            }
            return {
                batch: j?.currentChunk || importState.currentChunk || 0,
                totalBatches: j?.totalChunks || importState.totalChunks || 0
            };
        };

        const getImportResumeStatusMessage = (job) => {
            const j = job || importState;
            if (!IS_BACKGROUND_IMPORT && isBackgroundRunnerActive()) {
                const progress = getImportResumeProgress(j);
                const file = j?.fileName || 'database';
                if (progress.rowsTotal && progress.rowsDone != null) {
                    return `Import continuing in background — ${Number(progress.rowsDone).toLocaleString()}/${Number(progress.rowsTotal).toLocaleString()} rows · ${file}`;
                }
                const batch = progress.batch ?? j?.currentChunk ?? 0;
                const total = progress.totalBatches || j?.totalChunks || '?';
                return `Import continuing in background — batch ${Number(batch) + 1}/${total} · ${file}`;
            }
            const progress = getImportResumeProgress(j);
            const file = j?.fileName || 'database file';
            if (progress.rowsTotal && progress.rowsDone != null) {
                if (importState.phase === 'awaiting_file') {
                    return `Paused at ${Number(progress.rowsDone).toLocaleString()}/${Number(progress.rowsTotal).toLocaleString()} rows — re-attach ${file} to resume automatically.`;
                }
                return `Paused at ${Number(progress.rowsDone).toLocaleString()}/${Number(progress.rowsTotal).toLocaleString()} rows — press Resume to continue.`;
            }
            const startBatch = progress.batch ?? j?.currentChunk ?? 0;
            const total = progress.totalBatches || j?.totalChunks || '?';
            if (importState.phase === 'awaiting_file') {
                return startBatch > 0
                    ? `Select ${file} to continue from batch ${startBatch + 1}/${total}. Import will resume automatically once the file is selected.`
                    : `Select ${file} (${formatBytes(j.fileSize || 0)}) to continue. Import will resume automatically once the file is selected.`;
            }
            if (importState.phase === 'error') {
                return `Import interrupted — press Resume to continue from batch ${startBatch + 1}/${total}.`;
            }
            if (importState.phase === 'awaiting_pattern_config') {
                const sig = importState.patternGate?.signature || 'new pattern';
                return `New record pattern (${sig}) — configure field mapping in the dialog, then continue.`;
            }
            return `Import paused at batch ${startBatch + 1}/${total} — press Resume to continue.`;
        };

        const fileFromIdbEntry = (stored, job) => {
            if (!stored?.blob) return null;
            return stored.blob instanceof File
                ? stored.blob
                : new File([stored.blob], stored.name || job.fileName, { lastModified: stored.lastModified || job.fileLastModified || 0 });
        };

        const beginImportWithFile = async (file, job, startBatch, detected) => {
            if (importState.running) {
                alert('Import is already running.');
                return false;
            }
            if (!filesMatchJob(file, job)) {
                alert(`File mismatch. Select the same file: ${job.fileName} (${formatBytes(job.fileSize)})`);
                return false;
            }
            importState.sessionFile = file;
            importState.paused = false;
            importState.stopped = false;
            importState.phase = 'extracting';
            if (job?.pipelineMeta) {
                importState.pipelineMeta = repairImportPipelineMeta(file, job.pipelineMeta);
            }
            const resumeDetected = getImportDetectedFromJob(job);
            const progress = getImportResumeProgress(job);
            if (progress.rowsDone > 0 && progress.rowsTotal) {
                setImportStatusMessage(
                    `Resuming ${resumeDetected.label} from row ${Number(progress.rowsDone).toLocaleString()} of ${Number(progress.rowsTotal).toLocaleString()}…`,
                    { active: true }
                );
            } else if (startBatch > 0) {
                setImportStatusMessage(
                    `Resuming ${resumeDetected.label || job.formatLabel || job.fileName} from batch ${startBatch + 1}/${job.totalChunks}…`,
                    { active: true }
                );
            } else {
                setImportStatusMessage(`Resuming ${resumeDetected.label || job.formatLabel || job.fileName}…`, { active: true });
            }
            updateImportUi();
            await ensureProfileStoreForImport(file);
            await executeImportLoop(file, startBatch, detected || resumeDetected);
            return true;
        };
        let globalImportIdb = null;
        const closeImportIdb = () => {
            if (globalImportIdb) {
                globalImportIdb.close();
                globalImportIdb = null;
            }
        };

        const openImportIdb = () => new Promise((resolve, reject) => {
            if (globalImportIdb) return resolve(globalImportIdb);
            let hasTimedOut = false;
            const timeout = setTimeout(() => {
                hasTimedOut = true;
                console.warn('Import IDB open timed out');
                reject(new Error('DB_OPEN_TIMEOUT'));
            }, 30000);
            const req = indexedDB.open(IMPORT_IDB_NAME, IMPORT_IDB_VERSION);
            req.onupgradeneeded = (ev) => {
                const db = ev.target.result;
                if (!db.objectStoreNames.contains(IMPORT_IDB_STORE)) {
                    db.createObjectStore(IMPORT_IDB_STORE);
                }
                if (!db.objectStoreNames.contains(DOCS_ARCHIVE_STORE)) {
                    db.createObjectStore(DOCS_ARCHIVE_STORE);
                }
                if (!db.objectStoreNames.contains(PROFILES_STORE)) {
                    const store = db.createObjectStore(PROFILES_STORE, { keyPath: 'id' });
                    store.createIndex('createdAt', 'createdAt', { unique: false });
                    store.createIndex('nameLower', 'nameLower', { unique: false });
                    store.createIndex('type', 'type', { unique: false });
                }
            };
            req.onsuccess = () => {
                clearTimeout(timeout);
                if (hasTimedOut) {
                    try { req.result.close(); } catch (e) {}
                    return;
                }
                globalImportIdb = req.result;
                globalImportIdb.onversionchange = () => {
                    if (globalImportIdb) globalImportIdb.close();
                    globalImportIdb = null;
                };
                resolve(globalImportIdb);
            };
            req.onerror = () => {
                clearTimeout(timeout);
                if (!hasTimedOut) reject(req.error);
            };
            req.onblocked = () => {
                clearTimeout(timeout);
                if (!hasTimedOut) {
                    console.warn('Import IDB open blocked');
                    reject(new Error('DB_BLOCKED'));
                }
            };
        });

        const idbArchiveGet = (db, key) => new Promise((resolve, reject) => {
            const timeout = setTimeout(() => reject(new Error('IDB_GET_TIMEOUT')), 2000);
            try {
                const tx = db.transaction(DOCS_ARCHIVE_STORE, 'readonly');
                const store = tx.objectStore(DOCS_ARCHIVE_STORE);
                const req = store.get(key);
                req.onsuccess = () => {
                    clearTimeout(timeout);
                    resolve(req.result ?? null);
                };
                req.onerror = () => {
                    clearTimeout(timeout);
                    reject(req.error);
                };
            } catch (e) {
                clearTimeout(timeout);
                reject(e);
            }
        });

        const idbArchivePut = (db, key, value) => new Promise((resolve, reject) => {
            const tx = db.transaction(DOCS_ARCHIVE_STORE, 'readwrite');
            const req = tx.objectStore(DOCS_ARCHIVE_STORE).put(value, key);
            req.onsuccess = () => resolve();
            req.onerror = () => reject(req.error);
        });

        const idbArchiveDelete = (db, key) => new Promise((resolve, reject) => {
            const tx = db.transaction(DOCS_ARCHIVE_STORE, 'readwrite');
            const req = tx.objectStore(DOCS_ARCHIVE_STORE).delete(key);
            req.onsuccess = () => resolve();
            req.onerror = () => reject(req.error);
        });

        const idbSaveDossiersSharded = async (items) => {
            const db = await openImportIdb();
            try {
                const n = items.length;
                const shardCount = Math.max(1, Math.ceil(n / DOCS_ARCHIVE_SHARD_SIZE));
                for (let s = 0; s < shardCount; s++) {
                    const start = s * DOCS_ARCHIVE_SHARD_SIZE;
                    const end = Math.min(start + DOCS_ARCHIVE_SHARD_SIZE, n);
                    const shard = new Array(end - start);
                    for (let j = start; j < end; j++) shard[j - start] = compactDossierForStorage(items[j]);
                    await idbArchivePut(db, `shard_${s}`, shard);
                    if (s % 2 === 1) await yieldToMainThread();
                }
                await idbArchivePut(db, DOCS_ARCHIVE_META_KEY, {
                    version: 2,
                    shards: shardCount,
                    count: n,
                    updatedAt: Date.now()
                });
                await idbArchiveDelete(db, DOCS_ARCHIVE_KEY);
            } finally {
                db.close();
            }
        };

        const idbSaveDossiers = async (payload) => {
            if (Array.isArray(payload) && payload.length > DOCS_ARCHIVE_SHARD_SIZE) {
                await idbSaveDossiersSharded(payload);
                return;
            }
            const db = await openImportIdb();
            try {
                await idbArchivePut(db, DOCS_ARCHIVE_KEY, payload);
                await idbArchiveDelete(db, DOCS_ARCHIVE_META_KEY);
                for (let s = 0; s < 64; s++) {
                    try { await idbArchiveDelete(db, `shard_${s}`); } catch (e) { break; }
                }
            } finally {
                db.close();
            }
        };

        const idbPutFile = async (jobId, file) => {
            const db = await openImportIdb();
            return new Promise((resolve, reject) => {
                const tx = db.transaction(IMPORT_IDB_STORE, 'readwrite');
                tx.objectStore(IMPORT_IDB_STORE).put({ blob: file, name: file.name, size: file.size, lastModified: file.lastModified }, jobId);
                tx.oncomplete = () => { db.close(); resolve(); };
                tx.onerror = () => { db.close(); reject(tx.error); };
            });
        };

        const idbGetFile = async (jobId) => {
            const db = await openImportIdb();
            return new Promise((resolve, reject) => {
                const tx = db.transaction(IMPORT_IDB_STORE, 'readonly');
                const req = tx.objectStore(IMPORT_IDB_STORE).get(jobId);
                req.onsuccess = () => { db.close(); resolve(req.result || null); };
                req.onerror = () => { db.close(); reject(req.error); };
            });
        };

        const idbDeleteFile = async (jobId) => {
            try {
                const db = await openImportIdb();
                await new Promise((resolve, reject) => {
                    const timeout = setTimeout(() => {
                        console.warn('idbDeleteFile timed out');
                        resolve(); // Treat as success
                    }, 2000);
                    try {
                        const tx = db.transaction(IMPORT_IDB_STORE, 'readwrite');
                        tx.objectStore(IMPORT_IDB_STORE).delete(jobId);
                        tx.oncomplete = () => { clearTimeout(timeout); db.close(); resolve(); };
                        tx.onerror = () => { clearTimeout(timeout); db.close(); reject(tx.error); };
                    } catch (e) {
                        clearTimeout(timeout);
                        reject(e);
                    }
                });
            } catch (e) { /* ignore */ }
        };

        const ensureImportFileCached = async (file, jobId = importState.jobId) => {
            if (!file || !jobId) return false;
            if (importState.storedInIdb) {
                try {
                    const stored = await idbGetFile(jobId);
                    if (stored?.blob) return true;
                } catch (e) { /* recache below */ }
            }
            if (file.size > IMPORT_FILE_STORE_MAX) {
                importState.storedInIdb = false;
                saveImportJob();
                return false;
            }
            try {
                await idbPutFile(jobId, file);
                importState.storedInIdb = true;
                saveImportJob();
                return true;
            } catch (e) {
                console.warn('Could not cache import file for resume', e);
                importState.storedInIdb = false;
                saveImportJob();
                return false;
            }
        };

        const slimPipelineMetaForJob = (meta) => {
            if (!meta) return null;
            const slim = {
                chunkByteSize: meta.chunkByteSize,
                totalChunks: meta.totalChunks,
                rowsTotal: meta.rowsTotal || meta.totalRows,
                batchSize: meta.batchSize,
                rowOffset: meta.rowOffset,
                directMap: meta.directMap,
                forceDirectMap: meta.forceDirectMap,
                textHeuristic: meta.textHeuristic,
                mega: meta.mega,
                schema: meta.schema,
                schemaConfig: meta.schemaConfig
            };
            if (meta.textStreamState) {
                slim.textStreamState = {
                    fileBytePos: meta.textStreamState.fileBytePos,
                    partial: String(meta.textStreamState.partial || '').slice(0, 8192),
                    batchNum: meta.textStreamState.batchNum
                };
            }
            if (meta.schemaStreamState) {
                slim.schemaStreamState = {
                    fileBytePos: meta.schemaStreamState.fileBytePos,
                    partial: String(meta.schemaStreamState.partial || '').slice(0, 8192),
                    batchNum: meta.schemaStreamState.batchNum,
                    rowsDone: meta.schemaStreamState.rowsDone
                };
            }
            if (meta.streamState) {
                slim.streamState = {
                    bytePos: meta.streamState.bytePos,
                    batchNum: meta.streamState.batchNum
                };
            }
            if (meta.cursors) slim.cursors = meta.cursors;
            return slim;
        };

        const saveImportJob = () => {
            if (isImportWorkflowDismissed()) return;
            const cfg = getDocsAiConfig();
            const job = {
                id: importState.jobId,
                fileName: importState.fileName,
                fileSize: importState.fileSize,
                fileLastModified: importState.fileLastModified,
                chunkByteSize: importState.chunkByteSize,
                totalChunks: importState.totalChunks,
                currentChunk: importState.currentChunk,
                bytesProcessed: importState.bytesProcessed,
                recordsFound: importState.recordsFound,
                recordsCreated: importState.recordsCreated,
                recordsMerged: importState.recordsMerged,
                phase: importState.phase,
                paused: importState.paused,
                stopped: importState.stopped,
                storedInIdb: importState.storedInIdb,
                fileFormat: importState.fileFormat,
                formatLabel: importState.formatLabel,
                importMode: importState.importMode,
                pipelineMeta: slimPipelineMetaForJob(importState.pipelineMeta),
                schemaMapping: importState.schemaMapping,
                schemaConfig: importState.schemaConfig,
                provider: cfg.provider,
                model: cfg.model,
                updatedAt: Date.now()
            };
            try {
                localStorage.setItem(IMPORT_JOB_KEY, JSON.stringify(job));
            } catch (e) {
                console.warn('Could not persist import job', e);
            }
        };

        const loadImportJob = () => {
            try {
                const raw = localStorage.getItem(IMPORT_JOB_KEY);
                return raw ? JSON.parse(raw) : null;
            } catch (e) {
                return null;
            }
        };

        const clearImportJob = async () => {
            const job = loadImportJob();
            if (job?.id) await idbDeleteFile(job.id);
            localStorage.removeItem(IMPORT_JOB_KEY);
        };

        const loadAnalysisJob = () => {
            try {
                const raw = localStorage.getItem(ANALYSIS_JOB_KEY);
                return raw ? JSON.parse(raw) : null;
            } catch (e) {
                return null;
            }
        };

        const hasActiveImportOrAnalysisJob = () => {
            const job = loadImportJob();
            if (job && !job.stopped && job.phase !== 'done' && job.phase !== 'idle') return true;
            const analysisJob = loadAnalysisJob();
            return !!(analysisJob && ['analyzing', 'awaiting_analysis_file', 'awaiting_config', 'awaiting_pattern_config'].includes(analysisJob.phase));
        };

        const saveAnalysisJob = async () => {
            if (isImportWorkflowDismissed()) return;
            if (!importState.analysisJobId) return;
            const job = {
                id: importState.analysisJobId,
                phase: importState.phase,
                fileName: importState.fileName,
                fileSize: importState.fileSize,
                fileLastModified: importState.fileLastModified,
                storedInIdb: importState.analysisStoredInIdb,
                reuseImportFileId: importState.analysisFileReuseImportId || null,
                linkedImportJobId: importState.linkedAnalysisImportJobId || null,
                analysisProgress: importState.analysisProgress,
                analysisLabel: importState.analysisLabel,
                resumeStage: importState.analysisResumeStage || 'start',
                config: {
                    detected: importConfigState.detected,
                    schema: importConfigState.schema,
                    samples: importConfigState.samples,
                    sampleIndex: importConfigState.sampleIndex,
                    mode: importConfigState.mode,
                    patternSignature: importConfigState.patternSignature,
                    schemaConfig: importConfigState.schemaConfig,
                    uncoveredKeys: importConfigState.uncoveredKeys || []
                },
                updatedAt: Date.now()
            };
            try {
                localStorage.setItem(ANALYSIS_JOB_KEY, JSON.stringify(job));
            } catch (e) {
                console.warn('Could not persist analysis job', e);
            }
        };

        const clearAnalysisJob = async () => {
            const job = loadAnalysisJob();
            localStorage.removeItem(ANALYSIS_JOB_KEY);
            importState.analysisJobId = null;
            importState.analysisResumeStage = 'start';
            importState.analysisFileReuseImportId = null;
            importState.linkedAnalysisImportJobId = null;
            if (job?.id && job.storedInIdb && !job.reuseImportFileId && String(job.id).startsWith('analysis_')) {
                idbDeleteFile(job.id).catch(() => {});
            }
        };

        const filesMatchAnalysisJob = (file, job) => {
            if (!file || !job) return false;
            return file.name === job.fileName && file.size === job.fileSize;
        };

        const resolveAnalysisFile = async (job) => {
            const j = job || loadAnalysisJob();
            if (!j) return null;
            try {
                if (j.reuseImportFileId) {
                    const rec = await idbGetFile(j.reuseImportFileId);
                    if (rec?.blob) return new File([rec.blob], rec.name, { lastModified: rec.lastModified });
                }
                if (j.storedInIdb && j.id) {
                    const rec = await idbGetFile(j.id);
                    if (rec?.blob) return new File([rec.blob], rec.name, { lastModified: rec.lastModified });
                }
            } catch (e) { /* ignore */ }
            return null;
        };

        const prepareAnalysisPersistence = async (file) => {
            importState.analysisJobId = importState.analysisJobId || ('analysis_' + Date.now());
            importState.fileName = file.name;
            importState.fileSize = file.size;
            importState.fileLastModified = file.lastModified;
            importState.analysisResumeStage = 'start';
            importState.analysisFileReuseImportId = null;
            const importJob = loadImportJob();
            if (importJob?.storedInIdb && importJob.id && filesMatchJob(file, importJob)) {
                importState.analysisFileReuseImportId = importJob.id;
                importState.analysisStoredInIdb = true;
            } else if (file.size <= IMPORT_FILE_STORE_MAX) {
                try {
                    await idbPutFile(importState.analysisJobId, file);
                    importState.analysisStoredInIdb = true;
                } catch (e) {
                    console.warn('Could not cache analysis file', e);
                    importState.analysisStoredInIdb = false;
                    importState.sessionFile = file;
                }
            } else {
                importState.analysisStoredInIdb = false;
                importState.sessionFile = file;
            }
            await saveAnalysisJob();
        };

        const clearAllImportStorage = async () => {
            localStorage.removeItem(IMPORT_JOB_KEY);
            localStorage.removeItem(ANALYSIS_JOB_KEY);
            localStorage.removeItem(IMPORT_RUNNER_LOCK_KEY);
            try { localStorage.removeItem(SCHEMA_CONFIGS_KEY); } catch (e) { /* ignore */ }
            try { localStorage.removeItem('deus_import_completed_at'); } catch (e) { /* ignore */ }
            try { localStorage.removeItem('deus_import_background_requested'); } catch (e) { /* ignore */ }
            try { localStorage.removeItem('deus_docs_data'); } catch (e) { /* ignore */ }
            try {
                if (typeof DeusProfileStore !== 'undefined') {
                    if (typeof DeusProfileStore.deleteDb === 'function') {
                        await DeusProfileStore.deleteDb();
                    } else {
                        await DeusProfileStore.clearAll();
                        if (typeof DeusProfileStore.closeDb === 'function') {
                            await DeusProfileStore.closeDb();
                        }
                    }
                }
            } catch (e) { /* ignore */ }
            try {
                closeImportIdb(); // Close our global connection before deleting!
                await new Promise((resolve, reject) => {
                    const timeout = setTimeout(() => {
                        console.warn('IMPORT_IDB delete timed out');
                        resolve(); // Treat as success to prevent UI hang
                    }, 2000);
                    try {
                        const req = indexedDB.deleteDatabase(IMPORT_IDB_NAME);
                        req.onsuccess = () => { clearTimeout(timeout); resolve(); };
                        req.onerror = () => { clearTimeout(timeout); reject(req.error); };
                        req.onblocked = () => {
                            console.warn('Database delete blocked');
                            clearTimeout(timeout);
                            resolve(); // continue if blocked
                        };
                    } catch (e) {
                        clearTimeout(timeout);
                        reject(e);
                    }
                });
            } catch (e) { /* ignore */ }
            try { fetch('/api/archive', { method: 'DELETE' }).catch(() => {}); } catch (e) {}
        };

        const resetDocsArchiveCompletely = async ({ skipConfirm = false } = {}) => {
            if (!skipConfirm) {
                const ok = confirm(
                    'Clear all imported profiles, import progress, cached database files, and saved field mappings?\n\nThis removes every profile from the archive so you can run a fresh import.'
                );
                if (!ok) return false;
            }

            importState.stopped = true;
            importState.running = false;
            importState.paused = false;
            importState.abortController?.abort();
            importState.analysisAbortController?.abort();
            stopRunnerLockHeartbeat();
            clearRunnerLock('reset');

            dossiers = [];
            profileStoreMode = false;
            archiveProfileCount = 0;
            profileWorkingSet.clear();
            profileStorePending = [];
            invalidateArchiveSourceStatsCache();
            await clearAllImportStorage();
            await clearImportJob();
            await clearAnalysisJob();
            await saveData();

            Object.assign(importState, {
                running: false,
                paused: false,
                stopped: false,
                abortController: null,
                jobId: null,
                totalChunks: 0,
                currentChunk: 0,
                chunkByteSize: IMPORT_CHUNK_BYTES_BASE,
                fileName: '',
                fileSize: 0,
                fileLastModified: 0,
                bytesProcessed: 0,
                recordsFound: 0,
                recordsCreated: 0,
                recordsMerged: 0,
                phase: 'idle',
                storedInIdb: false,
                fileFormat: 'text',
                formatLabel: 'Text',
                importMode: 'text',
                pipelineMeta: null,
                schemaMapping: null,
                schemaConfig: null,
                importDetected: null,
                patternGate: null,
                sessionFile: null,
                pendingImportSamples: null,
                analysisProgress: 0,
                analysisLabel: '',
                analysisJobId: null,
                analysisResumeStage: 'start',
                analysisStoredInIdb: false,
                analysisFileReuseImportId: null,
                linkedAnalysisImportJobId: null,
                analysisAbortController: null,
                statusMessage: ''
            });
            lastImportArchiveUiCount = 0;
            lastAnalysisStatusLabel = '';
            lastImportStatusMessage = '';
            lastImportStatsMessage = '';
            importConfigState = {
                file: null, detected: null, schema: null, samples: [], sampleIndex: 0,
                mode: 'initial', patternSignature: null, schemaConfig: null
            };

            closeImportConfigModal();
            setImportBarVisible(false);
            invalidateListCaches();
            archiveLoadState = { loading: false, loaded: dossiers.length, total: dossiers.length };
            gridPage = 1;
            archiveGridPainted = false;
            renderFilterBar();
            showGrid();
            scheduleRenderGrid({ force: true });
            updateImportUi();
            return true;
        };
        window.resetDocsArchiveCompletely = resetDocsArchiveCompletely;

        const applyImportJobToState = (job) => {
            importState.jobId = job.id;
            importState.fileName = job.fileName;
            importState.fileSize = job.fileSize;
            importState.fileLastModified = job.fileLastModified || 0;
            importState.chunkByteSize = job.chunkByteSize;
            importState.totalChunks = job.totalChunks;
            importState.currentChunk = job.currentChunk || 0;
            importState.bytesProcessed = job.bytesProcessed || 0;
            importState.recordsFound = job.recordsFound || 0;
            importState.recordsCreated = job.recordsCreated || 0;
            importState.recordsMerged = job.recordsMerged || 0;
            importState.phase = job.phase;
            importState.paused = !!job.paused;
            importState.stopped = !!job.stopped;
            importState.storedInIdb = !!job.storedInIdb;
            importState.fileFormat = job.fileFormat || 'text';
            importState.formatLabel = job.formatLabel || 'Text';
            importState.importMode = job.importMode || 'text';
            importState.pipelineMeta = job.pipelineMeta || null;
            importState.schemaMapping = job.schemaMapping || null;
            importState.schemaConfig = job.schemaConfig || (job.schemaMapping ? { defaultSchema: job.schemaMapping, patterns: {} } : null);
        };

        const filesMatchJob = (file, job) => {
            if (!file || !job) return false;
            return file.name === job.fileName && file.size === job.fileSize;
        };

        const formatBytes = (bytes) => {
            if (bytes < 1024) return bytes + ' B';
            if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
            if (bytes < 1024 * 1024 * 1024) return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
            return (bytes / (1024 * 1024 * 1024)).toFixed(2) + ' GB';
        };

        const getImportChunkByteSize = (fileSize, mega = false) => {
            if (mega) {
                if (fileSize <= 50 * 1024 * 1024) return 2 * 1024 * 1024;
                if (fileSize <= 250 * 1024 * 1024) return 4 * 1024 * 1024;
                return 8 * 1024 * 1024;
            }
            if (fileSize <= 2 * 1024 * 1024) return 12 * 1024;
            if (fileSize <= 50 * 1024 * 1024) return 24 * 1024;
            if (fileSize <= 500 * 1024 * 1024) return 32 * 1024;
            return 48 * 1024;
        };

        const planImportChunks = (fileSize, mega = false) => {
            const chunkByteSize = getImportChunkByteSize(fileSize, mega);
            const totalChunks = Math.max(1, Math.ceil(fileSize / chunkByteSize));
            return { chunkByteSize, totalChunks };
        };

        const trimChunkForAi = (text, maxChars = 32768) => {
            if (text.length <= maxChars) return text;
            return text.slice(0, maxChars) + '\n\n[... chunk truncated for model context limit ...]';
        };

        const readImportChunkAt = async (file, chunkIndex, chunkByteSize) => {
            const start = chunkIndex * chunkByteSize;
            const end = Math.min(start + chunkByteSize, file.size);
            const blob = file.slice(start, end);
            try {
                return await blob.text();
            } catch (e) {
                const buf = await blob.arrayBuffer();
                return new TextDecoder('utf-8', { fatal: false }).decode(buf);
            }
        };

        const yieldToMainThread = () => new Promise(resolve => {
            setTimeout(resolve, 0);
        });

        const IMPORT_ROW_BATCH_SIZE = 25;
        const IMPORT_ROW_BATCH_SIZE_FAST = 1000;
        const IMPORT_ROW_BATCH_SIZE_TURBO = 2500;
        const IMPORT_ROW_BATCH_SIZE_MEGA = 5000;
        const IMPORT_ROW_BATCH_SIZE_GIGA = 10000;
        const SQLJS_BASE = new URL('vendor/sql.js/', window.location.href).href;

        const COL_PATTERNS = {
            name: /^(name|full_?name|display_?name|real_?name|profile_?name|owner_?name|שם)$/i,
            firstName: /^(first_?name|fname|given_?name|prénom|vorname)$/i,
            lastName: /^(last_?name|lname|surname|family_?name|nachname)$/i,
            email: /^(e?-?mail|email_?address|user_?email|mail|e_mail)$/i,
            username: /^(user_?name|login|handle|screen_?name|nick(name)?|account_?name|vanity|pseudo)$/i,
            password: /^(pass(word)?|passwd|pwd|password_?hash|pass_?hash|hash)$/i,
            phone: /^(phone|mobile|tel(ephone)?|cell|msisdn|contact_?number|טלפון|phone_?number)$/i,
            userId: /^(user_?id|account_?id|member_?id|profile_?id|uid|record_?id)$/i,
            fbId: /^(fb_?id|fbid|facebook_?id)$/i,
            nationalId: /^(national_?id|id_?number|ssn|social_?security|ת\.?ז|מספר_?זהות|tz|teudat_?zeut|identity_?card|id_card|personal_?id)$/i,
            bio: /^(bio|about|description|summary|notes|quote|remarks)$/i,
            location: /^(location|address|country|locale|hometown|current_?city|current_?location|region|postal|zip|zipcode)$/i,
            city: /^(city|town|yishuv|עיר|locality|municipality|settlement|יישוב)$/i,
            street: /^(street|street_?name|רח|רחוב|st\.?|addr(ess)?_?line|address1|address_?1)$/i,
            tribe: /^(tribe|שבט|clan|family_?name|caste)$/i,
            parentName: /^(parent|guardian|father|mother|אם|אב|הורה|parent_?name)$/i,
            neighborhood: /^(neighborhood|quarter|שכונה|area|district|suburb|block)$/i,
            houseNumber: /^(house|building|בית|house_?number|house_?no|num|apt|apartment|unit)$/i,
            website: /^(website|url|homepage|site|link|social_?link|profile_?url|social_?url|fb_?url|facebook_?url|instagram_?url|twitter_?url|linkedin_?url|profile_?link|web_?page)$/i,
            dob: /^(dob|birth(day)?|date_?of_?birth|birthdate|birth_?day|year_?of_?birth|yob|birth_?date)$/i,
            gender: /^(gender|sex|מין|male_female)$/i,
            age: /^(age|years?_?old|גיל)$/i,
            occupation: /^(occupation|job|title|profession|work|employer|company|position|role)$/i,
            locale: /^(locale|language|lang|lng)$/i
        };

        const COL_ROLE_BY_PATTERN = [
            ['name', COL_PATTERNS.name], ['firstName', COL_PATTERNS.firstName], ['lastName', COL_PATTERNS.lastName],
            ['email', COL_PATTERNS.email], ['username', COL_PATTERNS.username], ['password', COL_PATTERNS.password],
            ['phone', COL_PATTERNS.phone], ['nationalId', COL_PATTERNS.nationalId], ['fbId', COL_PATTERNS.fbId],
            ['userId', COL_PATTERNS.userId], ['gender', COL_PATTERNS.gender], ['age', COL_PATTERNS.age],
            ['dob', COL_PATTERNS.dob], ['website', COL_PATTERNS.website], ['city', COL_PATTERNS.city],
            ['street', COL_PATTERNS.street], ['tribe', COL_PATTERNS.tribe], ['parentName', COL_PATTERNS.parentName],
            ['neighborhood', COL_PATTERNS.neighborhood], ['houseNumber', COL_PATTERNS.houseNumber],
            ['occupation', COL_PATTERNS.occupation], ['bio', COL_PATTERNS.bio], ['location', COL_PATTERNS.location],
            ['locale', COL_PATTERNS.locale]
        ];

        const inferColumnRoleFromSamples = (colName, samples) => {
            const cl = String(colName || '').toLowerCase().trim();
            if (!cl || /^col_\d+$/i.test(cl)) {
                /* headerless — fall through to value inference */
            } else {
                for (const [role, pattern] of COL_ROLE_BY_PATTERN) {
                    if (pattern.test(cl)) return role;
                }
                if (/^id$/i.test(cl)) return 'userId';
            }

            const values = (samples || [])
                .map(s => String(s?.[colName] ?? '').trim())
                .filter(v => v.length > 0)
                .slice(0, 24);
            if (!values.length) return 'custom';

            const score = {};
            const bump = (role, n = 1) => { score[role] = (score[role] || 0) + n; };
            values.forEach(v => {
                if (isEmailFormValue(v) || extractEmailFromValue(v)) bump('email', 3);
                else if (v.includes('@') && /\.[^\s@]{2,}/.test(v)) bump('email', 1);
                if (extractWebUrl(v)) bump('website', 2);
                if (/^\+?\d[\d\s\-()]{7,16}$/.test(v.replace(/\s/g, '')) || /^0\d{8,12}$/.test(v.replace(/\D/g, ''))) bump('phone', 2);
                if (/^\d{8,9}$/.test(v.replace(/\D/g, ''))) bump('nationalId', 2);
                if (/^(male|female|m|f|ז|נ|man|woman|boy|girl)$/i.test(v)) bump('gender', 2);
                if (/^\d{1,3}$/.test(v) && Number(v) >= 1 && Number(v) <= 120) bump('age', 1);
                if (/^\d{4}[\-\/\.]\d{1,2}[\-\/\.]\d{1,2}/.test(v) || /^\d{1,2}[\-\/\.]\d{1,2}[\-\/\.]\d{4}/.test(v)) bump('dob', 2);
                if (isValidPersonName(v) && v.split(/\s+/).length >= 2) bump('name', 2);
                else if (isValidPersonName(v) && !/^\d+$/.test(v)) bump('name', 1);
                if (/^[\u0590-\u05FF]/.test(v) && v.length >= 2 && v.length <= 40) {
                    if (/^שבט\b/.test(v)) bump('tribe', 2);
                    else if (/^רח\b/.test(v)) bump('street', 2);
                    else if (!score.name) bump('name', 1);
                }
            });

            let bestRole = 'custom';
            let bestScore = 0;
            Object.entries(score).forEach(([role, n]) => {
                const weighted = n / values.length;
                if (weighted > bestScore) { bestScore = weighted; bestRole = role; }
            });
            return bestScore >= 0.35 ? bestRole : 'custom';
        };

        const scoreHeuristicSchema = (schema, samples) => {
            if (!schema?.fields?.length || !samples?.length) return 0;
            let ok = 0;
            const limit = Math.min(samples.length, 12);
            for (let i = 0; i < limit; i++) {
                const rec = applySchemaMapping(samples[i], schema, null, { format: 'schema', table: '', columns: [] });
                if (!rec) continue;
                const hasName = isValidPersonName(rec.name || getRecordDisplayName(rec));
                const hasId = !!(rec.matchKeys?.phones?.length || rec.matchKeys?.emails?.length
                    || rec.matchKeys?.fbIds?.length || (rec.customFields || []).some(f => /national id|phone|email/i.test(String(f.title))));
                if (hasName || hasId) ok++;
            }
            const roleCoverage = schema.fields.filter(f => f.role && f.role !== 'ignore' && f.role !== 'custom').length
                / Math.max(1, schema.fields.length);
            return (ok / limit) * 0.75 + roleCoverage * 0.25;
        };

        const USER_TABLE_HINTS = /user|account|member|person|profile|contact|customer|client|auth|credential|login/i;
        const SKIP_TABLES = /^sqlite_|android_metadata|schema_version|migration/i;

        let sqlJsModule = null;
        const getSqlJs = async () => {
            if (sqlJsModule) return sqlJsModule;
            if (typeof initSqlJs !== 'function') throw new Error('SQLite parser failed to load (vendor/sql.js/sql-wasm.js).');
            sqlJsModule = await initSqlJs({ locateFile: (f) => SQLJS_BASE + f });
            return sqlJsModule;
        };

        const DELIMITER_CANDIDATES = ['\t', '|', ';', ','];
        const MULTI_SPACE_DELIM = '\0__MULTI_SPACE__\0';
        const DASH_FIELD_DELIM = '\0__DASH_FIELD__\0';

        const parseLineFields = (line, delim) => {
            if (delim === MULTI_SPACE_DELIM) return line.trim().split(/\s{2,}/).filter(Boolean);
            if (delim === DASH_FIELD_DELIM) return line.trim().split(/\s*-\s*/).map(p => p.trim()).filter(Boolean);
            return parseDelimitedLine(line, delim);
        };

        const isCompositeIdentityLine = (line) => {
            const s = String(line || '').trim();
            if (!s || s.length < 8) return false;
            if (parseCompositeIdentityLine(s)) return true;
            return /\d{9,13}/.test(s) && /facebook/i.test(s) && /\s-\s/.test(s);
        };

        const inferDashFieldColumns = (parts) => {
            if (!parts?.length) return [];
            const line = parts.join(' - ');
            const parsed = parseCompositeIdentityLine(line);
            let nameIdx = parts.length - 1;
            if (parsed?.name) {
                const exact = parts.findIndex(p => String(p).trim() === parsed.name.trim());
                if (exact >= 0) nameIdx = exact;
                else {
                    const fuzzy = parts.findIndex(p => isValidPersonName(p));
                    if (fuzzy >= 0) nameIdx = fuzzy;
                }
            }
            const cols = parts.map((p, i) => {
                if (extractWebUrl(p)) return 'profile_url';
                if (/^\d{9,13}$/.test(String(p).replace(/\D/g, ''))) return 'phone';
                if (/@/.test(p)) return 'email';
                if (isEmailFormValue(p) || extractEmailFromValue(p)) return 'email';
                if (i === nameIdx) return 'name';
                return `col_${i}`;
            });
            if (!cols.includes('name') && parts.length) cols[nameIdx] = 'name';
            return cols;
        };

        const sniffDashFieldDelim = (lines) => {
            if (!lines?.length) return null;
            const hits = lines.filter(isCompositeIdentityLine).length / lines.length;
            if (hits < 0.45) return null;
            const sample = lines.find(isCompositeIdentityLine) || lines[0];
            const parts = parseLineFields(sample, DASH_FIELD_DELIM);
            if (parts.length < 2) return null;
            const columns = parts.length >= 3
                ? inferDashFieldColumns(parts)
                : parts.map((_, i) => `col_${i}`);
            return { delim: DASH_FIELD_DELIM, columns, hits };
        };

        const sniffTextDelimAndColumns = async (file) => {
            const sampleBytes = Math.min(file.size, 65536);
            let sample;
            try { sample = await file.slice(0, sampleBytes).text(); }
            catch (e) {
                const buf = await file.slice(0, sampleBytes).arrayBuffer();
                sample = new TextDecoder('utf-8', { fatal: false }).decode(buf);
            }
            const lines = sample.split(/\r?\n/).filter(l => l.trim()).slice(0, 80);
            if (lines.length < 2) return null;
            let best = null;
            for (const delim of DELIMITER_CANDIDATES) {
                const hits = lines.filter(l => l.includes(delim)).length / lines.length;
                if (hits < 0.55) continue;
                const cols = parseDelimitedLine(lines[0], delim);
                if (cols.length >= 3 && (!best || cols.length > best.columns.length)) {
                    best = { delim, columns: cols.map((c, i) => String(c || '').trim() || `col_${i}`), hits };
                }
            }
            const msHits = lines.filter(l => /\s{2,}/.test(l)).length / lines.length;
            if (msHits >= 0.55) {
                const cols = lines[0].trim().split(/\s{2,}/).filter(Boolean);
                if (cols.length >= 3 && (!best || cols.length > best.columns.length)) {
                    best = { delim: MULTI_SPACE_DELIM, columns: cols.map((c, i) => String(c || '').trim() || `col_${i}`), hits: msHits };
                }
            }
            const dash = sniffDashFieldDelim(lines);
            if (dash && (!best || dash.hits >= 0.55)) {
                best = { delim: dash.delim, columns: dash.columns, hits: dash.hits };
            }
            return best;
        };

        const rowNumericRatio = (cols) => {
            if (!cols?.length) return 0;
            const num = cols.filter(c => /^\d+([.,]\d+)?$/.test(String(c).trim())).length;
            return num / cols.length;
        };

        const scoreDelimitedCandidate = (lines, delim) => {
            const parsed = lines.map(l => parseLineFields(l, delim)).filter(cols => cols.length >= 2);
            if (parsed.length < 3) return null;
            const widths = parsed.map(c => c.length);
            const widthCounts = {};
            widths.forEach(w => { widthCounts[w] = (widthCounts[w] || 0) + 1; });
            let bestWidth = widths[0];
            let bestCount = 0;
            Object.entries(widthCounts).forEach(([w, n]) => {
                if (n > bestCount) { bestCount = n; bestWidth = Number(w); }
            });
            const minConsistent = bestWidth >= 4 ? 0.65 : 0.75;
            const consistent = widths.filter(w => w === bestWidth || Math.abs(w - bestWidth) <= 1).length / widths.length;
            if (consistent < minConsistent || bestWidth < 2) return null;
            const score = consistent * bestWidth + (bestWidth >= 4 ? 3 : 0);
            return { width: bestWidth, consistent, score, parsed };
        };

        const analyzeDelimitedStructure = async (file) => {
            const sampleBytes = Math.min(file.size, file.size > 50 * 1024 * 1024 ? 4 * 1024 * 1024 : 1024 * 1024);
            let sample;
            try {
                sample = await file.slice(0, sampleBytes).text();
            } catch (e) {
                const buf = await file.slice(0, sampleBytes).arrayBuffer();
                sample = new TextDecoder('utf-8', { fatal: false }).decode(buf);
            }
            const lines = sample.split(/\r?\n/).filter(l => l.trim()).slice(0, 500);
            if (lines.length < 2) return null;

            let best = null;
            const dash = sniffDashFieldDelim(lines);
            if (dash) {
                const scored = scoreDelimitedCandidate(lines, dash.delim);
                best = scored
                    ? { ...scored, delim: dash.delim, columns: dash.columns }
                    : {
                        width: dash.columns.length,
                        consistent: dash.hits,
                        score: dash.hits * dash.columns.length,
                        parsed: lines.map(l => parseLineFields(l, dash.delim)),
                        delim: dash.delim,
                        columns: dash.columns
                    };
            }
            for (const delim of [...DELIMITER_CANDIDATES, MULTI_SPACE_DELIM, DASH_FIELD_DELIM]) {
                if (delim === DASH_FIELD_DELIM && dash) continue;
                const cand = scoreDelimitedCandidate(lines, delim);
                if (!cand) continue;
                if (!best || cand.score > best.score) best = { ...cand, delim };
            }
            if (!best || best.width < 2) return null;

            const headerCols = best.parsed[0];
            const hasKnownHeader = headerCols.some(c =>
                USER_TABLE_HINTS.test(String(c)) ||
                Object.values(COL_PATTERNS).some(p => p.test(String(c))) ||
                /^id$/i.test(String(c))
            );
            const headerLooksLikeData = rowNumericRatio(headerCols) > 0.55;
            const row2Numeric = best.parsed[1] ? rowNumericRatio(best.parsed[1]) : 0;
            const sampleRows = hasKnownHeader ? best.parsed.slice(1, 21) : best.parsed.slice(0, 20);
            const sampleObjs = sampleRows.map(vals => {
                const obj = {};
                headerCols.forEach((c, i) => { obj[c || `col_${i}`] = vals[i] ?? ''; });
                return obj;
            });
            const headerRoles = headerCols.map(c => inferColumnRoleFromSamples(c, sampleObjs));
            const valueMappedCols = headerRoles.filter(r => r !== 'custom').length;
            const hasHeader = best.delim === DASH_FIELD_DELIM
                ? false
                : (hasKnownHeader || (valueMappedCols >= 2 && !headerLooksLikeData)
                    || (!headerLooksLikeData && row2Numeric >= headerLooksLikeData));
            const resolvedColumns = best.delim === DASH_FIELD_DELIM && best.columns?.length
                ? best.columns
                : (hasHeader
                    ? headerCols.map((c, i) => String(c || '').trim() || `col_${i}`)
                    : headerCols.map((_, i) => `col_${i}`));
            const format = best.delim === DASH_FIELD_DELIM ? 'txt'
                : best.delim === '\t' ? 'tsv'
                : best.delim === MULTI_SPACE_DELIM ? 'txt'
                : 'csv';
            const label = best.delim === '\t' ? 'TSV Spreadsheet'
                : best.delim === ',' ? 'CSV Spreadsheet'
                : best.delim === DASH_FIELD_DELIM ? 'Facebook identity export'
                : best.delim === MULTI_SPACE_DELIM ? 'Columnar Text'
                : 'Delimited Text';
            return {
                format,
                label,
                importMode: 'structured',
                delim: best.delim,
                hasHeader,
                columns: resolvedColumns,
                columnCount: best.width,
                forceDirectMap: true
            };
        };

        const detectDatabaseFormat = async (file) => {
            const ext = (file.name.split('.').pop() || '').toLowerCase();
            const headBuf = await file.slice(0, 512).arrayBuffer();
            const head = new Uint8Array(headBuf);
            const headText = new TextDecoder('utf-8', { fatal: false }).decode(head.slice(0, 64)).trim();

            if (headText.startsWith('SQLite format 3') || ['db', 'sqlite', 'sqlite3', 's3db'].includes(ext)) {
                return { format: 'sqlite', label: 'SQLite Database', importMode: 'structured' };
            }
            if (ext === 'json' || ext === 'jsonl' || headText.startsWith('[') || headText.startsWith('{')) {
                return { format: 'json', label: 'JSON Data', importMode: 'structured' };
            }
            if (ext === 'csv' || ext === 'tsv' || ext === 'txt') {
                const sample = new TextDecoder('utf-8', { fatal: false }).decode(head);
                const lines = sample.split('\n').filter(Boolean);
                if (lines.length >= 1) {
                    const delim = ext === 'tsv' || (lines[0].includes('\t') && !lines[0].includes(',')) ? '\t' : ',';
                    const cols = parseDelimitedLine(lines[0], delim);
                    if (cols.length >= 2 && cols.some(c => USER_TABLE_HINTS.test(c) || COL_PATTERNS.email.test(c) || COL_PATTERNS.username.test(c))) {
                        return {
                            format: delim === '\t' ? 'tsv' : 'csv',
                            label: delim === '\t' ? 'TSV Spreadsheet' : 'CSV Spreadsheet',
                            importMode: 'structured',
                            delim,
                            hasHeader: true,
                            columns: cols,
                            forceDirectMap: true
                        };
                    }
                }
                const deep = await analyzeDelimitedStructure(file);
                if (deep) return deep;
            }
            if (ext === 'sql' || /^(CREATE TABLE|INSERT INTO|PRAGMA)/i.test(headText)) {
                return { format: 'sql_dump', label: 'SQL Dump', importMode: 'structured' };
            }
            return { format: 'text', label: 'Plain Text', importMode: 'text' };
        };

        const parseDelimitedLine = (line, delim) => {
            const out = [];
            let cur = '';
            let inQ = false;
            for (let i = 0; i < line.length; i++) {
                const ch = line[i];
                if (ch === '"') { inQ = !inQ; continue; }
                if (!inQ && ch === delim) { out.push(cur.trim()); cur = ''; continue; }
                cur += ch;
            }
            out.push(cur.trim());
            return out.map(s => s.replace(/^"|"$/g, ''));
        };

        const readFileArrayBuffer = async (file, onProgress) => {
            if (file.size <= 64 * 1024 * 1024) {
                onProgress?.(file.size, file.size);
                return await file.arrayBuffer();
            }
            const chunkSize = 4 * 1024 * 1024;
            const out = new Uint8Array(file.size);
            let offset = 0;
            while (offset < file.size) {
                const end = Math.min(offset + chunkSize, file.size);
                const buf = await file.slice(offset, end).arrayBuffer();
                out.set(new Uint8Array(buf), offset);
                offset = end;
                onProgress?.(offset, file.size);
                await yieldToMainThread();
            }
            return out.buffer;
        };

        const scoreTableColumns = (columns) => {
            let score = 0;
            columns.forEach(c => {
                const cl = String(c).toLowerCase();
                if (COL_PATTERNS.email.test(cl)) score += 4;
                if (COL_PATTERNS.username.test(cl)) score += 3;
                if (COL_PATTERNS.name.test(cl) || COL_PATTERNS.firstName.test(cl)) score += 3;
                if (COL_PATTERNS.password.test(cl)) score += 2;
                if (COL_PATTERNS.phone.test(cl)) score += 2;
                if (COL_PATTERNS.nationalId.test(cl)) score += 2;
                if (COL_PATTERNS.userId.test(cl)) score += 1;
                if (COL_PATTERNS.website.test(cl)) score += 2;
                if (COL_PATTERNS.city.test(cl) || COL_PATTERNS.street.test(cl)) score += 1;
                if (USER_TABLE_HINTS.test(cl)) score += 1;
            });
            return score;
        };

        const openSqliteDatabase = async (file, onProgress) => {
            if (file.size > SQLITE_IMPORT_MAX_SIZE) {
                throw new Error(
                    `SQLite import is too large for browser memory. Split the database or reduce its size below ${formatBytes(SQLITE_IMPORT_MAX_SIZE)}.`
                );
            }
            const SQL = await getSqlJs();
            const statusEl = document.getElementById('importStatus');
            const largeSqlite = file.size > 200 * 1024 * 1024;
            if (statusEl) {
                setImportStatusMessage(
                    largeSqlite
                        ? `Loading large SQLite database (${formatBytes(file.size)}) — this may take several minutes…`
                        : `Loading SQLite database (${formatBytes(file.size)})…`,
                    { active: true }
                );
            }
            updateImportUi();
            const buffer = await readFileArrayBuffer(file, (done, total) => {
                if (statusEl) setImportStatusMessage(`Loading SQLite ${Math.round((done / total) * 100)}% (${formatBytes(done)}/${formatBytes(total)})…`, { animate: false, active: true });
            });
            const db = new SQL.Database(new Uint8Array(buffer));
            return { db, SQL };
        };

        const getSqliteUserTables = (db) => {
            const res = db.exec("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'");
            const names = res[0]?.values?.map(v => v[0]) || [];
            const scored = names
                .filter(n => !SKIP_TABLES.test(String(n)))
                .map(name => {
                    let rowCount = 0;
                    let columns = [];
                    try {
                        const info = db.exec(`PRAGMA table_info("${String(name).replace(/"/g, '""')}")`);
                        columns = info[0]?.values?.map(v => v[1]) || [];
                        const cnt = db.exec(`SELECT COUNT(*) AS c FROM "${String(name).replace(/"/g, '""')}"`);
                        rowCount = cnt[0]?.values?.[0]?.[0] || 0;
                    } catch (e) { /* skip broken tables */ }
                    const colScore = scoreTableColumns(columns);
                    const nameScore = USER_TABLE_HINTS.test(String(name)) ? 5 : 0;
                    return { name, columns, rowCount: Number(rowCount), score: colScore + nameScore };
                })
                .filter(t => t.rowCount > 0 && t.columns.length > 0);

            const userTables = scored.filter(t => t.score >= 2).sort((a, b) => b.score - a.score);
            if (userTables.length) return userTables;
            return scored.sort((a, b) => b.rowCount - a.rowCount);
        };

        const getStructuredBatchSize = (totalRows, directMap) => {
            if (!directMap) return IMPORT_ROW_BATCH_SIZE;
            if (totalRows > 5000000) return IMPORT_ROW_BATCH_SIZE_GIGA;
            if (totalRows > 2000000) return IMPORT_ROW_BATCH_SIZE_MEGA;
            if (totalRows > 500000) return IMPORT_ROW_BATCH_SIZE_TURBO;
            if (totalRows > 50000) return IMPORT_ROW_BATCH_SIZE_FAST;
            if (totalRows > 5000) return 250;
            return 100;
        };

        const createSqliteCursors = (tables) => tables.map(t => ({
            name: t.name,
            columns: t.columns,
            rowCount: t.rowCount,
            lastRowid: 0,
            rowsDone: 0,
            done: false
        }));

        const seekSqliteCursorsToRow = (db, cursors, targetRowSkip) => {
            let skip = Math.max(0, targetRowSkip);
            for (const cur of cursors) {
                if (skip <= 0) break;
                if (cur.done) continue;
                const remaining = cur.rowCount - cur.rowsDone;
                if (remaining <= 0) { cur.done = true; continue; }
                const toSkip = Math.min(skip, remaining);
                const safeName = String(cur.name).replace(/"/g, '""');
                const offset = cur.rowsDone + toSkip - 1;
                try {
                    const res = db.exec(`SELECT rowid FROM "${safeName}" ORDER BY rowid ASC LIMIT 1 OFFSET ${offset}`);
                    const rid = res[0]?.values?.[0]?.[0];
                    if (rid != null) {
                        cur.lastRowid = rid;
                        cur.rowsDone += toSkip;
                        skip -= toSkip;
                        if (cur.rowsDone >= cur.rowCount) cur.done = true;
                    } else {
                        cur.done = true;
                        cur.rowsDone = cur.rowCount;
                        skip -= toSkip;
                    }
                } catch (e) {
                    cur.done = true;
                    break;
                }
            }
        };

        const fetchSqliteBatchKeyset = (db, cursors, batchSize) => {
            for (let ti = 0; ti < cursors.length; ti++) {
                const cur = cursors[ti];
                if (cur.done) continue;
                const safeName = String(cur.name).replace(/"/g, '""');
                let res;
                try {
                    res = db.exec(`SELECT rowid, * FROM "${safeName}" WHERE rowid > ${cur.lastRowid} ORDER BY rowid ASC LIMIT ${batchSize}`);
                } catch (e) {
                    console.warn(`Keyset fetch failed for ${cur.name}, falling back to OFFSET`, e);
                    try {
                        res = db.exec(`SELECT * FROM "${safeName}" LIMIT ${batchSize} OFFSET ${cur.rowsDone}`);
                    } catch (err) {
                        console.error(`OFFSET fetch also failed for ${cur.name}`, err);
                        cur.done = true;
                        continue;
                    }
                }
                if (!res.length || !res[0].values.length) {
                    cur.done = true;
                    continue;
                }
                const cols = res[0].columns;
                const rowidIdx = cols.indexOf('rowid');
                const dataCols = cols.filter(c => c !== 'rowid');
                const rows = res[0].values.map(vals => {
                    const obj = {};
                    cols.forEach((col, i) => {
                        if (col !== 'rowid') obj[col] = vals[i];
                    });
                    return obj;
                });
                const lastRid = res[0].values[res[0].values.length - 1][rowidIdx];
                cur.lastRowid = lastRid;
                cur.rowsDone += rows.length;
                if (rows.length < batchSize || cur.rowsDone >= cur.rowCount) cur.done = true;
                return {
                    format: 'sqlite',
                    formatLabel: 'SQLite Database',
                    table: cur.name,
                    columns: dataCols.length ? dataCols : cols.filter(c => c !== 'rowid'),
                    rows,
                    tableIndex: ti,
                    directMap: canDirectMapColumns(dataCols.length ? dataCols : cols)
                };
            }
            return null;
        };

        const sqliteBatchIndexToCursor = (batchIndex, tables, batchSize) => {
            let rem = batchIndex;
            for (let ti = 0; ti < tables.length; ti++) {
                const batches = Math.ceil(tables[ti].rowCount / batchSize);
                if (rem < batches) return { tableIndex: ti, rowOffset: rem * batchSize };
                rem -= batches;
            }
            return null;
        };

        const fetchSqliteBatch = (db, tables, batchIndex, batchSize) => {
            const cursor = sqliteBatchIndexToCursor(batchIndex, tables, batchSize);
            if (!cursor) return null;
            const table = tables[cursor.tableIndex];
            const safeName = String(table.name).replace(/"/g, '""');
            const res = db.exec(`SELECT * FROM "${safeName}" LIMIT ${batchSize} OFFSET ${cursor.rowOffset}`);
            if (!res.length || !res[0].values.length) return null;
            const rows = res[0].values.map(vals => {
                const obj = {};
                res[0].columns.forEach((col, i) => { obj[col] = vals[i]; });
                return obj;
            });
            return {
                format: 'sqlite',
                formatLabel: 'SQLite Database',
                table: table.name,
                columns: res[0].columns,
                rows,
                batchIndex,
                tableIndex: cursor.tableIndex,
                rowOffset: cursor.rowOffset
            };
        };

        const buildSqlitePipeline = async (file, resumeMeta = null) => {
            const { db } = await openSqliteDatabase(file);
            const tables = getSqliteUserTables(db);
            if (!tables.length) {
                db.close();
                throw new Error('No user/account tables found in SQLite file.');
            }
            const totalRows = tables.reduce((sum, t) => sum + t.rowCount, 0);
            const directMap = tables.every(t => canDirectMapColumns(t.columns));
            let batchSize = resumeMeta?.batchSize || getStructuredBatchSize(totalRows, directMap);
            if (directMap) {
                const ideal = getStructuredBatchSize(totalRows, true);
                if (batchSize < ideal) batchSize = ideal;
            }
            const cursors = resumeMeta?.cursors?.length
                ? resumeMeta.cursors.map(c => ({ ...c }))
                : createSqliteCursors(tables);
            const totalBatches = Math.max(1, Math.ceil(totalRows / batchSize));
            return {
                format: 'sqlite',
                formatLabel: 'SQLite Database',
                importMode: 'structured',
                totalBatches,
                batchSize,
                rowsTotal: totalRows,
                directMap,
                pipelineMeta: {
                    tables: tables.map(t => ({ name: t.name, columns: t.columns, rowCount: t.rowCount })),
                    batchSize,
                    cursors,
                    rowsTotal: totalRows,
                    directMap,
                    keyset: true
                },
                db,
                tables,
                cursors,
                getBatch: () => fetchSqliteBatchKeyset(db, cursors, batchSize),
                close: () => { try { db.close(); } catch (e) {} }
            };
        };

        const parseCsvRowsFromFile = async (file, delim) => {
            const text = await file.text();
            const lines = text.split(/\r?\n/).filter(l => l.trim());
            if (!lines.length) return { columns: [], rows: [] };
            const columns = parseDelimitedLine(lines[0], delim);
            const rows = lines.slice(1).map(line => {
                const vals = parseDelimitedLine(line, delim);
                const obj = {};
                columns.forEach((c, i) => { obj[c] = vals[i] ?? ''; });
                return obj;
            }).filter(r => Object.values(r).some(v => String(v).trim()));
            return { columns, rows };
        };

        const buildDelimitedPipeline = async (file, format) => {
            const delim = format === 'tsv' ? '\t' : ',';
            const { columns, rows } = await parseCsvRowsFromFile(file, delim);
            if (!rows.length) throw new Error('No data rows found in spreadsheet.');
            const directMap = canDirectMapColumns(columns);
            const batchSize = file.size > 50 * 1024 * 1024
                ? getStructuredBatchSize(rows.length, true)
                : (directMap ? IMPORT_ROW_BATCH_SIZE_FAST : IMPORT_ROW_BATCH_SIZE);
            const totalBatches = Math.ceil(rows.length / batchSize);
            const label = format === 'tsv' ? 'TSV Spreadsheet' : 'CSV Spreadsheet';
            return {
                format,
                formatLabel: label,
                importMode: 'structured',
                totalBatches,
                batchSize,
                rowsTotal: rows.length,
                directMap,
                pipelineMeta: { columns, totalRows: rows.length, batchSize, format, directMap, forceDirectMap: true },
                allRows: rows,
                columns,
                getBatch: (batchIndex) => {
                    const start = batchIndex * batchSize;
                    const slice = rows.slice(start, start + batchSize);
                    if (!slice.length) return null;
                    return { format, formatLabel: label, table: file.name, columns, rows: slice, batchIndex, directMap: true };
                },
                close: () => {}
            };
        };

        const readDelimitedRowsFromFile = async (file, state, batchSize, delim) => {
            const rows = [];
            const readChunkSize = 512 * 1024;
            while (rows.length < batchSize && state.bytePos < file.size) {
                const end = Math.min(state.bytePos + readChunkSize, file.size);
                let text;
                try {
                    text = await file.slice(state.bytePos, end).text();
                } catch (e) {
                    const buf = await file.slice(state.bytePos, end).arrayBuffer();
                    text = new TextDecoder('utf-8', { fatal: false }).decode(buf);
                }
                state.bytePos = end;
                const combined = state.partial + text;
                const lines = combined.split(/\r?\n/);
                state.partial = (state.bytePos < file.size) ? (lines.pop() || '') : '';

                for (let lineIndex = 0; lineIndex < lines.length; lineIndex++) {
                    const line = lines[lineIndex];
                    if (!line.trim()) continue;
                    if (!state.headerDone) {
                        const cols = parseLineFields(line, delim);
                        if (state.hasHeader) {
                            state.columns = state.columnsPreset || cols.map((c, i) => String(c || '').trim() || `col_${i}`);
                            state.headerDone = true;
                            continue;
                        }
                        state.columns = state.columnsPreset || cols.map((_, i) => `col_${i}`);
                        state.headerDone = true;
                    }
                    const vals = parseLineFields(line, delim);
                    if (!vals.length) continue;
                    const cols = state.columns || vals.map((_, i) => `col_${i}`);
                    if (state.columns && vals.length < cols.length - 2) continue;
                    const obj = {};
                    cols.forEach((c, i) => { obj[c] = vals[i] ?? ''; });
                    if (Object.values(obj).some(v => String(v).trim())) rows.push(obj);
                    if (rows.length >= batchSize) {
                        const remaining = lines.slice(lineIndex + 1);
                        if (remaining.length > 0) {
                            state.partial = remaining.join('\n') + (state.partial ? '\n' + state.partial : '');
                        }
                        break;
                    }
                }
            }
            return rows;
        };

        const buildStreamingDelimitedPipeline = (file, detected, resumeMeta = null) => {
            const delim = detected?.delim || resumeMeta?.delim || (detected?.format === 'tsv' ? '\t' : ',');
            const hasHeader = detected?.hasHeader !== false && resumeMeta?.hasHeader !== false;
            const columnsPreset = detected?.columns || resumeMeta?.columns || null;
            const streamState = resumeMeta?.streamState;
            const batchSize = resumeMeta?.batchSize || (file.size > 100 * 1024 * 1024 ? IMPORT_ROW_BATCH_SIZE_TURBO : IMPORT_ROW_BATCH_SIZE_FAST);
            const fmt = detected?.format || (delim === '\t' ? 'tsv' : 'csv');
            const label = detected?.label || (delim === '\t' ? 'TSV Spreadsheet' : 'Delimited Spreadsheet');

            const state = {
                bytePos: streamState?.bytePos || 0,
                partial: streamState?.partial || '',
                headerDone: streamState?.headerDone ?? (streamState ? true : !hasHeader),
                hasHeader,
                columns: streamState?.columns || columnsPreset,
                columnsPreset,
                batchNum: streamState?.batchNum || 0,
                done: false
            };

            const estRowBytes = Math.max(40, (state.columns?.length || detected?.columnCount || 8) * 4);
            const estRows = Math.max(1, Math.floor(file.size / estRowBytes));
            const totalBatches = Math.max(1, Math.ceil(estRows / batchSize));

            const pipeline = {
                format: fmt,
                formatLabel: label,
                importMode: 'structured',
                streaming: true,
                totalBatches,
                batchSize,
                directMap: true,
                pipelineMeta: {
                    delim,
                    hasHeader,
                    columns: state.columns,
                    batchSize,
                    directMap: true,
                    forceDirectMap: true,
                    streamState: {
                        bytePos: state.bytePos,
                        partial: state.partial,
                        headerDone: state.headerDone,
                        columns: state.columns,
                        batchNum: state.batchNum
                    },
                    format: fmt
                },
                getBatch: async () => {
                    if (state.done) return null;
                    let rows = [];
                    let attempts = 0;
                    while (!rows.length && state.bytePos < file.size && attempts < 32) {
                        rows = await readDelimitedRowsFromFile(file, state, batchSize, delim);
                        attempts++;
                    }
                    if (!rows.length) {
                        state.done = true;
                        return null;
                    }
                    const cols = state.columns || (rows[0] ? Object.keys(rows[0]) : []);
                    pipeline.pipelineMeta.columns = cols;
                    pipeline.pipelineMeta.streamState = {
                        bytePos: state.bytePos,
                        partial: state.partial,
                        headerDone: state.headerDone,
                        columns: state.columns,
                        batchNum: state.batchNum + 1
                    };
                    return {
                        format: fmt,
                        formatLabel: label,
                        table: file.name,
                        columns: cols,
                        rows,
                        batchIndex: state.batchNum++,
                        directMap: true
                    };
                },
                close: () => {}
            };
            return pipeline;
        };

        const buildJsonPipeline = async (file) => {
            if (file.size > STRUCTURED_IMPORT_MAX_SIZE) {
                throw new Error(
                    `JSON import is too large for browser memory. Split the file or use a smaller dataset below ${formatBytes(STRUCTURED_IMPORT_MAX_SIZE)}.`
                );
            }
            const text = await file.text();
            let data;
            try { data = JSON.parse(text); } catch (e) { throw new Error('Invalid JSON file.'); }
            let rows = [];
            if (Array.isArray(data)) rows = data;
            else if (data && typeof data === 'object') {
                const key = Object.keys(data).find(k => Array.isArray(data[k]) && data[k].length);
                rows = key ? data[key] : [data];
            }
            rows = rows.filter(r => r && typeof r === 'object');
            if (!rows.length) throw new Error('No records found in JSON.');
            const columns = [...new Set(rows.flatMap(r => Object.keys(r)))];
            const batchSize = IMPORT_ROW_BATCH_SIZE;
            const totalBatches = Math.ceil(rows.length / batchSize);
            return {
                format: 'json',
                formatLabel: 'JSON Data',
                importMode: 'structured',
                totalBatches,
                batchSize,
                pipelineMeta: { columns, totalRows: rows.length, batchSize },
                allRows: rows,
                columns,
                getBatch: (batchIndex) => {
                    const start = batchIndex * batchSize;
                    const slice = rows.slice(start, start + batchSize);
                    if (!slice.length) return null;
                    return { format: 'json', formatLabel: 'JSON Data', table: file.name, columns, rows: slice, batchIndex };
                },
                close: () => {}
            };
        };

        const extractInsertRowsFromSqlDump = (text) => {
            const rows = [];
            const insertRe = /INSERT\s+INTO\s+[`"']?(\w+)[`"']?\s*(?:\(([^)]+)\))?\s*VALUES\s*(.+?);/gis;
            let m;
            while ((m = insertRe.exec(text)) !== null) {
                const table = m[1];
                const cols = m[2] ? m[2].split(',').map(s => s.trim().replace(/[`"']/g, '')) : [];
                const valuesBlock = m[3];
                const tupleRe = /\(([^)]+)\)/g;
                let tm;
                while ((tm = tupleRe.exec(valuesBlock)) !== null) {
                    const vals = tm[1].split(',').map(s => s.trim().replace(/^'|'$/g, ''));
                    const obj = { _table: table };
                    if (cols.length) cols.forEach((c, i) => { obj[c] = vals[i] ?? ''; });
                    else vals.forEach((v, i) => { obj['col_' + i] = v; });
                    rows.push(obj);
                }
            }
            return rows;
        };

        const buildSqlDumpPipeline = async (file) => {
            const text = await file.text();
            const rows = extractInsertRowsFromSqlDump(text);
            if (!rows.length) throw new Error('No INSERT rows found in SQL dump.');
            const columns = [...new Set(rows.flatMap(r => Object.keys(r).filter(k => k !== '_table')))];
            const batchSize = IMPORT_ROW_BATCH_SIZE;
            const totalBatches = Math.ceil(rows.length / batchSize);
            return {
                format: 'sql_dump',
                formatLabel: 'SQL Dump',
                importMode: 'structured',
                totalBatches,
                batchSize,
                pipelineMeta: { columns, totalRows: rows.length, batchSize },
                allRows: rows,
                columns,
                getBatch: (batchIndex) => {
                    const start = batchIndex * batchSize;
                    const slice = rows.slice(start, start + batchSize);
                    if (!slice.length) return null;
                    return { format: 'sql_dump', formatLabel: 'SQL Dump', table: slice[0]?._table || file.name, columns, rows: slice, batchIndex };
                },
                close: () => {}
            };
        };

        const buildTextPipeline = (file, resumeMeta = null, detected = null) => {
            const mega = file.size > 4 * 1024 * 1024 || !!resumeMeta?.textStreamState || !!resumeMeta?.mega;
            const { chunkByteSize, totalChunks } = planImportChunks(file.size, mega);
            const streamState = resumeMeta?.textStreamState;
            const isFbIdentity = resumeMeta?.textDelim === DASH_FIELD_DELIM || detected?.delim === DASH_FIELD_DELIM;
            const state = {
                fileBytePos: streamState?.fileBytePos ?? streamState?.bytePos ?? 0,
                partial: streamState?.partial || '',
                batchNum: streamState?.batchNum || 0,
                done: false
            };

            const readAlignedTextChunk = async () => {
                let batchText = state.partial;
                state.partial = '';
                const readSize = 512 * 1024;
                while (batchText.length < chunkByteSize && state.fileBytePos < file.size) {
                    const end = Math.min(state.fileBytePos + readSize, file.size);
                    let slice;
                    try { slice = await file.slice(state.fileBytePos, end).text(); }
                    catch (e) {
                        const buf = await file.slice(state.fileBytePos, end).arrayBuffer();
                        slice = new TextDecoder('utf-8', { fatal: false }).decode(buf);
                    }
                    state.fileBytePos = end;
                    batchText += slice;
                }
                if (state.fileBytePos < file.size) {
                    const lastNl = batchText.lastIndexOf('\n');
                    if (lastNl < 0) {
                        state.partial = batchText;
                        return '';
                    }
                    state.partial = batchText.slice(lastNl + 1);
                    batchText = batchText.slice(0, lastNl + 1);
                }
                return batchText;
            };

            const pipeline = {
                format: 'text',
                formatLabel: isFbIdentity ? 'Facebook identity export (fast)' : (mega ? 'Columnar Text (fast)' : 'Plain Text'),
                importMode: isFbIdentity ? 'structured' : 'text',
                streaming: mega,
                textHeuristic: mega,
                totalBatches: totalChunks,
                chunkByteSize,
                pipelineMeta: {
                    chunkByteSize,
                    totalChunks,
                    mega,
                    textStreamState: { fileBytePos: state.fileBytePos, partial: state.partial, batchNum: state.batchNum },
                    textColumns: resumeMeta?.textColumns || resumeMeta?.columns || detected?.columns || null,
                    textDelim: resumeMeta?.textDelim || resumeMeta?.delim || detected?.delim || null,
                    forceDirectMap: !!(resumeMeta?.forceDirectMap || detected?.forceDirectMap || resumeMeta?.textColumns || detected?.columns)
                },
                getBatch: async (batchIndex) => {
                    if (mega) {
                        if (state.done) return null;
                        let text = '';
                        let attempts = 0;
                        while (!text && state.fileBytePos < file.size && attempts < 24) {
                            text = await readAlignedTextChunk();
                            attempts++;
                        }
                        if (!text) {
                            if (state.partial && state.fileBytePos >= file.size) {
                                text = state.partial;
                                state.partial = '';
                            } else {
                                state.done = true;
                                return null;
                            }
                        }
                        const byteStart = Math.max(0, state.fileBytePos - text.length - state.partial.length);
                        pipeline.pipelineMeta.textStreamState = {
                            fileBytePos: state.fileBytePos,
                            partial: state.partial,
                            batchNum: state.batchNum + 1
                        };
                        return {
                            format: 'text',
                            formatLabel: pipeline.formatLabel,
                            table: file.name,
                            columns: [],
                            rows: [],
                            rawText: text,
                            batchIndex: state.batchNum++,
                            byteStart,
                            byteEnd: state.fileBytePos
                        };
                    }
                    const start = batchIndex * chunkByteSize;
                    const end = Math.min(start + chunkByteSize, file.size);
                    const text = await readImportChunkAt(file, batchIndex, chunkByteSize);
                    return { format: 'text', formatLabel: 'Plain Text', table: file.name, columns: [], rows: [], rawText: text, batchIndex, byteStart: start, byteEnd: end };
                },
                close: () => {}
            };
            return pipeline;
        };

        const createImportPipeline = async (file, detected, resumeMeta = null) => {
            if (importState.schemaMapping || importState.schemaConfig) {
                const schema = importState.schemaConfig?.defaultSchema || importState.schemaMapping;
                const meta = resumeMeta || {};
                if (importState.schemaConfig) meta.schemaConfig = importState.schemaConfig;
                return buildSchemaMappedPipeline(file, schema, meta);
            }
            const fmt = detected?.format || 'text';
            const useStreaming = file.size > 1024 * 1024 || !!resumeMeta?.streamState || !!resumeMeta?.schemaStreamState;
            if (fmt === 'sqlite') return buildSqlitePipeline(file, resumeMeta);
            if (fmt === 'csv' || fmt === 'tsv') {
                if (useStreaming) return buildStreamingDelimitedPipeline(file, detected, resumeMeta);
                return buildDelimitedPipeline(file, fmt);
            }
            if (fmt === 'json') return buildJsonPipeline(file);
            if (fmt === 'sql_dump') return buildSqlDumpPipeline(file);
            const textMeta = {
                ...(resumeMeta || {}),
                ...(detected?.delim ? {
                    textDelim: detected.delim,
                    textColumns: detected.columns || resumeMeta?.textColumns || null,
                    forceDirectMap: !!detected.forceDirectMap
                } : {})
            };
            return buildTextPipeline(file, textMeta, detected);
        };

        const canDirectMapColumns = (columns, sampleRows = null) => {
            if (!columns?.length) return false;
            if (columns.some(c =>
                Object.values(COL_PATTERNS).some(p => p.test(String(c))) || /^id$/i.test(String(c))
            )) return true;
            if (sampleRows?.length) {
                let mapped = 0;
                columns.forEach(col => {
                    if (inferColumnRoleFromSamples(col, sampleRows) !== 'custom') mapped++;
                });
                return mapped >= Math.min(2, Math.max(1, Math.ceil(columns.length * 0.2)));
            }
            return false;
        };

        const mapRowToPersonaDirect = (columns, rowObj, tableName, file, batch, opts = {}) => {
            const record = {
                type: 'person',
                name: getRowDisplayName(columns, rowObj),
                matchKeys: { emails: [], phones: [], usernames: [], fbIds: [] },
                customFields: [],
                links: [],
                tags: ['Imported', tableName].filter(Boolean),
                contact: '', bio: '', location: '', website: '', dob: '', aliases: ''
            };
            const entries = columns?.length
                ? columns.map(c => [c, rowObj[c]])
                : Object.entries(rowObj).filter(([k]) => k !== '_table');

            entries.forEach(([col, raw]) => {
                if (raw == null || raw === '') return;
                const val = String(raw).trim();
                if (!val) return;
                const cl = String(col).toLowerCase();
                const webUrl = extractWebUrl(val);

                if (COL_PATTERNS.firstName.test(cl)) {
                    record.name = getRowDisplayName(columns, rowObj);
                } else if (COL_PATTERNS.lastName.test(cl)) {
                    record.name = getRowDisplayName(columns, rowObj);
                } else if (COL_PATTERNS.name.test(cl) && isValidPersonName(val)) {
                    if (!record.name) record.name = val;
                    else if (record.name !== val) record.aliases = record.aliases ? record.aliases + ' · ' + val : val;
                } else if (COL_PATTERNS.email.test(cl) || isEmailFormValue(val) || extractEmailFromValue(val)) {
                    const email = extractEmailFromValue(val) || val.trim();
                    record.matchKeys.emails.push(email);
                    if (!record.contact) record.contact = email;
                } else if (COL_PATTERNS.username.test(cl)) {
                    record.matchKeys.usernames.push(val);
                    if (!record.name && isValidPersonName(val)) record.name = val;
                } else if (COL_PATTERNS.password.test(cl)) {
                    pushCustomField(record, 'Password', val);
                } else if (COL_PATTERNS.phone.test(cl)) {
                    record.matchKeys.phones.push(val);
                    record.contact = record.contact ? record.contact + ' · ' + val : val;
                } else if (COL_PATTERNS.nationalId.test(cl) || (/^\d{8,9}$/.test(val.replace(/\D/g, '')) && cl.includes('id'))) {
                    pushCustomField(record, 'National ID', val);
                } else if (COL_PATTERNS.city.test(cl)) {
                    record.location = record.location ? record.location + ', ' + val : val;
                    pushCustomField(record, 'City', val);
                } else if (COL_PATTERNS.street.test(cl)) {
                    pushCustomField(record, 'Street', val);
                    if (!record.location) record.location = val;
                } else if (COL_PATTERNS.tribe.test(cl)) {
                    pushCustomField(record, 'Tribe', val);
                } else if (COL_PATTERNS.parentName.test(cl)) {
                    pushCustomField(record, 'Parent / guardian', val);
                } else if (COL_PATTERNS.neighborhood.test(cl)) {
                    pushCustomField(record, 'Neighborhood', val);
                } else if (COL_PATTERNS.houseNumber.test(cl)) {
                    pushCustomField(record, 'House number', val);
                } else if (COL_PATTERNS.fbId.test(cl) || (cl === 'id' && /^\d+$/.test(val))) {
                    record.matchKeys.fbIds.push(val.replace(/\D/g, ''));
                    pushCustomField(record, 'Facebook ID', val);
                } else if (COL_PATTERNS.userId.test(cl)) {
                    pushCustomField(record, 'User ID', val);
                } else if (COL_PATTERNS.gender.test(cl)) {
                    pushCustomField(record, 'Gender', normalizeGenderDisplay(val));
                } else if (COL_PATTERNS.age.test(cl)) {
                    pushCustomField(record, 'Age', val.replace(/\D/g, '') || val);
                } else if (COL_PATTERNS.occupation.test(cl)) {
                    record.occupation = record.occupation ? record.occupation + ' · ' + val : val;
                } else if (COL_PATTERNS.locale.test(cl)) {
                    pushCustomField(record, 'Locale', val);
                    const countryFromLocale = normalizeCountryToken(val);
                    if (countryFromLocale && countryFromLocale.length <= 3) {
                        pushCustomField(record, 'Country', getCountryLabel(countryFromLocale));
                    }
                } else if (/^country|nation$/i.test(cl)) {
                    pushCustomField(record, 'Country', val);
                } else if (COL_PATTERNS.bio.test(cl)) {
                    record.bio = record.bio ? record.bio + ' ' + val : val;
                } else if (COL_PATTERNS.location.test(cl)) {
                    if (!record.location) record.location = val;
                    else pushCustomField(record, col, val);
                } else if (COL_PATTERNS.website.test(cl) || webUrl) {
                    const url = webUrl || (val.startsWith('http') ? normalizeProfileUrl(val) : '');
                    if (url) {
                        record.website = record.website || url;
                        addLinkIfNew(record, url, linkLabelForUrl(url));
                    }
                } else if (COL_PATTERNS.dob.test(cl)) {
                    record.dob = val;
                } else if (webUrl) {
                    addLinkIfNew(record, webUrl, linkLabelForUrl(webUrl));
                }
            });

            return finalizeImportRecord(record, columns, rowObj, file, batch || { format: 'sqlite', formatLabel: 'Database', table: tableName, columns }, opts);
        };

        const STRUCTURED_MAPPING_PROMPT = `You map structured database rows to dossier persona profiles.

The input is PARSED database data (SQLite table rows, CSV rows, or JSON objects) — NOT raw binary.
Each row object is one database entry. Create exactly ONE persona record per row. Never skip rows.

Return ONLY valid JSON:
{
  "records": [
    {
      "type": "person",
      "matchKeys": { "name": "", "emails": [], "phones": [], "usernames": [] },
      "name": "Display name",
      "contact": "",
      "bio": "",
      "location": "",
      "website": "",
      "dob": "",
      "customFields": [{ "title": "Field", "value": "value" }],
      "links": [],
      "tags": ["Imported"]
    }
  ]
}

Rules:
- Build a natural human profile: full name, gender, age or date of birth, residence, phone/email contact, and a short bio sentence when possible.
- Map gender/sex → customFields title "Gender"; age → "Age"; dob/birthday → dob field.
- Map street/city/neighborhood into location as a readable address (e.g. "Neighborhood, City").
- Map ALL other columns: locale, hometown, relationship, education, work/occupation, tribe, parent, national ID → appropriate fields or customFields with clear titles.
- Profile / social URLs (Facebook, Instagram, LinkedIn, X, etc.) → role "website": set website field and add a links[] entry with the platform label (Facebook, Instagram, Link, etc.). Facebook numeric IDs still go to customFields "Facebook ID" when extractable.
- Never use numeric-only IDs as display name — derive from first_name+last_name, username, or email.
- matchKeys.fbIds for Facebook numeric IDs. Same person across databases merges via email, phone, username, fbIds.
- JSON only — no markdown, no explanation.`;

        const TEXT_EXTRACTION_PROMPT = `You extract persona records from unstructured text data.

Return ONLY valid JSON: { "records": [ ... ] }

Each record needs: type, matchKeys (name, emails, phones, usernames), name, contact, customFields, tags.
Extract every distinct user/account/person in the excerpt. JSON only.`;

        const buildStructuredUserContent = (batch, file) => {
            return [
                `DATABASE FORMAT: ${batch.formatLabel}`,
                `SOURCE FILE: ${file.name} (${formatBytes(file.size)})`,
                `TABLE: ${batch.table}`,
                `COLUMNS: ${(batch.columns || []).join(', ') || '(from row keys)'}`,
                `ROWS IN BATCH: ${batch.rows.length} (batch ${batch.batchIndex + 1})`,
                '',
                'Each JSON object below is one database row. Create one persona profile per row.',
                '',
                '--- ROWS ---',
                JSON.stringify(batch.rows, null, 0)
            ].join('\n');
        };

        const processStructuredBatch = async (batch, file, matchIndex, signal) => {
            const useFast = batch.directMap || canDirectMapColumns(batch.columns) || importState.pipelineMeta?.forceDirectMap;
            if (useFast) {
                let records = [];
                for (let i = 0; i < batch.rows.length; i++) {
                    const rec = mapRowToPersonaDirect(batch.columns, batch.rows[i], batch.table, file, batch, { fast: true });
                    if (rec) records.push(rec);
                    if (records.length >= 2500) {
                        processImportRecords(records, matchIndex);
                        records = [];
                        await flushProfileStorePending(true);
                        await yieldToMainThread();
                    }
                }
                if (records.length) {
                    processImportRecords(records, matchIndex);
                    await flushProfileStorePending(true);
                }
                return;
            }
            const userContent = buildStructuredUserContent(batch, file);
            const response = await callDocsAiWithRetry(STRUCTURED_MAPPING_PROMPT, userContent, signal);
            const records = parseExtractionJson(response);
            records.forEach((rec, idx) => {
                if (!batch.rows[idx]) return;
                if (!rec.name || !isValidPersonName(rec.name)) {
                    rec.name = getRowDisplayName(batch.columns, batch.rows[idx]);
                }
                rec.matchKeys = rec.matchKeys || { emails: [], phones: [], usernames: [], fbIds: [] };
                rec.customFields = rec.customFields || [];
                rec.links = rec.links || [];
                const finalized = finalizeImportRecord(rec, batch.columns, batch.rows[idx], file, batch);
                if (!finalized) records[idx] = null;
            });
            processImportRecords(records.filter(Boolean), matchIndex);
        };

        const rowObjFromDashLine = (line) => {
            const parts = parseLineFields(line, DASH_FIELD_DELIM);
            const cols = inferDashFieldColumns(parts);
            const obj = { _rawLine: line };
            cols.forEach((c, j) => { obj[c] = parts[j] ?? ''; });
            return { cols, obj };
        };

        const importHeuristicLine = (line, file, batch) => {
            line = String(line || '').trim();
            if (!line || line.length < 3) return null;
            if (isCompositeIdentityLine(line)) {
                const { cols, obj } = rowObjFromDashLine(line);
                return mapRowToPersonaDirect(cols, obj, file.name, file, batch, { fast: true });
            }
            const emailRe = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;
            const phoneRe = /(?:\+?\d[\d\s\-().]{7,}\d)/g;
            const emails = [...new Set(line.match(emailRe) || [])];
            const phones = [...new Set(line.match(phoneRe) || [])];
            let name = line.replace(emailRe, '').replace(phoneRe, '').replace(/[,|;|\t]/g, ' ').replace(/\s+/g, ' ').trim();
            if (!name || name.length > 120) name = emails[0]?.split('@')[0] || '';
            if (!isValidPersonName(name) && !emails.length && !phones.length) return null;
            const rec = {
                type: 'person',
                name: isValidPersonName(name) ? name : (emails[0]?.split('@')[0] || `Record ${importState.recordsFound + 1}`),
                matchKeys: { emails, phones, usernames: [], fbIds: [] },
                customFields: [],
                links: [],
                tags: ['Imported', file.name],
                contact: emails[0] || phones[0] || '',
                bio: '', location: '', website: '', dob: '', aliases: ''
            };
            return finalizeImportRecord(rec, [], { _rawLine: line }, file, batch, { fast: true });
        };

        const processDelimitedTextLines = async (lines, delim, columns, file, batch, matchIndex, skipHeader) => {
            let records = [];
            for (let i = skipHeader ? 1 : 0; i < lines.length; i++) {
                const line = lines[i];
                const vals = parseLineFields(line, delim);
                if (!vals.length || (columns && vals.length < columns.length - 2)) continue;
                const cols = columns || vals.map((_, i) => `col_${i}`);
                const obj = {};
                cols.forEach((c, idx) => { obj[c] = vals[idx] ?? ''; });
                const rec = mapRowToPersonaDirect(cols, obj, file.name, file, batch, { fast: true });
                if (rec) records.push(rec);
                if (records.length >= 2500) {
                    processImportRecords(records, matchIndex);
                    records = [];
                    await flushProfileStorePending(true);
                    await yieldToMainThread();
                }
            }
            if (records.length) {
                processImportRecords(records, matchIndex);
                await flushProfileStorePending(true);
            }
            return records.length;
        };

        const processTextBatchHeuristic = async (batch, file, matchIndex) => {
            const text = batch.rawText || '';
            if (!text.trim()) return;
            const lines = text.split(/\r?\n/).filter(l => l.trim());
            if (!lines.length) return;

            const meta = importState.pipelineMeta || {};
            let delim = meta.textDelim;
            let columns = meta.textColumns;

            if (!delim) {
                const dashRatio = lines.filter(isCompositeIdentityLine).length / lines.length;
                if (dashRatio >= 0.45) {
                    delim = DASH_FIELD_DELIM;
                    const sniffed = sniffDashFieldDelim(lines);
                    columns = sniffed?.columns || ['phone', 'profile_url', 'name'];
                    meta.textDelim = delim;
                    meta.textColumns = columns;
                } else {
                    for (const d of ['\t', '|', ';', ',']) {
                        const ratio = lines.filter(l => l.includes(d)).length / lines.length;
                        if (ratio >= 0.5) { delim = d; break; }
                    }
                }
                if (!delim && lines.filter(l => /\s{2,}/.test(l)).length / lines.length >= 0.5) {
                    delim = MULTI_SPACE_DELIM;
                }
            }

            if (delim) {
                if (!columns && delim !== DASH_FIELD_DELIM && !meta.headerSkipped && (batch.batchIndex || 0) === 0 && (importState.bytesProcessed || 0) === 0) {
                    const sniffed = parseLineFields(lines[0], delim);
                    if (sniffed.length >= 3) {
                        columns = sniffed.map((c, i) => String(c || '').trim() || `col_${i}`);
                        meta.textColumns = columns;
                        meta.textDelim = delim;
                        meta.headerSkipped = true;
                        importState.pipelineMeta = meta;
                    }
                }
                if (columns || delim) {
                    meta.textDelim = delim;
                    if (!columns && delim === DASH_FIELD_DELIM) {
                        columns = sniffDashFieldDelim(lines)?.columns
                            || inferDashFieldColumns(parseLineFields(lines[0], DASH_FIELD_DELIM));
                    }
                    if (columns) meta.textColumns = columns;
                    importState.pipelineMeta = meta;
                    const skipHeader = delim !== DASH_FIELD_DELIM && !!columns && !meta.headerSkipped && (batch.batchIndex || 0) === 0 && (importState.bytesProcessed || 0) === 0;
                    if (skipHeader) meta.headerSkipped = true;
                    await processDelimitedTextLines(lines, delim, columns, file, batch, matchIndex, skipHeader);
                    return;
                }
            }

            let records = [];
            for (let i = 0; i < lines.length; i++) {
                const finalized = importHeuristicLine(lines[i], file, batch);
                if (finalized) records.push(finalized);
                if (records.length >= 2500) {
                    processImportRecords(records, matchIndex);
                    records = [];
                    await flushProfileStorePending(true);
                    await yieldToMainThread();
                }
            }
            if (records.length) {
                processImportRecords(records, matchIndex);
                await flushProfileStorePending(true);
            }
        };

        const processTextBatch = async (batch, file, matchIndex, signal) => {
            const useHeuristic = (importState.totalChunks || 0) > 100
                || importState.pipelineMeta?.mega
                || importState.pipelineMeta?.textStreamState;
            if (useHeuristic) {
                await processTextBatchHeuristic(batch, file, matchIndex);
                return;
            }
            const aiText = trimChunkForAi(batch.rawText || '');
            if (!aiText.trim()) return;
            const userContent = `File: ${file.name} (${formatBytes(file.size)})\nChunk ${batch.batchIndex + 1} · bytes ${batch.byteStart}-${batch.byteEnd}\n\n--- DATA ---\n${aiText}`;
            const response = await callDocsAiWithRetry(TEXT_EXTRACTION_PROMPT, userContent, signal);
            const records = parseExtractionJson(response);
            processImportRecords(records, matchIndex);
        };

        const IMPORT_EXTRACTION_PROMPT = STRUCTURED_MAPPING_PROMPT;

        const normalizeEmail = (v) => String(v || '').toLowerCase().trim();
        const normalizePhone = (v) => String(v || '').replace(/\D/g, '');
        const normalizeNameKey = (v) => String(v || '').toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();

        const collectIdentityKeys = (doc) => {
            const emails = new Set();
            const phones = new Set();
            const usernames = new Set();
            const fbIds = new Set();
            const addEmail = (s) => { const e = normalizeEmail(s); if (e && e.includes('@')) emails.add(e); };
            const addPhone = (s) => { const p = normalizePhone(s); if (p.length >= 7) phones.add(p); };
            const addUsername = (s) => { const u = normalizeNameKey(s); if (u) usernames.add(u); };
            const addFbId = (s) => { const id = String(s || '').replace(/\D/g, ''); if (id.length >= 5) fbIds.add(id); };

            String(doc.contact || '').split(/[,;|·\n]/).forEach(part => {
                part = part.trim();
                if (part.includes('@')) addEmail(part);
                else addPhone(part);
            });
            (doc.customFields || []).forEach(f => {
                const t = String(f.title || '').toLowerCase();
                const v = String(f.value || '');
                if (t.includes('email') || v.includes('@')) addEmail(v);
                if (t.includes('phone') || t.includes('mobile') || t.includes('tel')) addPhone(v);
                if (t.includes('username') || t.includes('login') || t.includes('handle')) addUsername(v);
                if (t.includes('facebook') && t.includes('id')) addFbId(v);
                if (t === 'user id' && /^\d+$/.test(v)) addFbId(v);
            });
            (doc.links || []).forEach(l => {
                const url = String(l.url || '');
                if (url.startsWith('mailto:')) addEmail(url.replace(/^mailto:/i, ''));
                const m = url.match(/[?&]id=(\d+)/);
                if (/facebook\.com/i.test(url) && m) addFbId(m[1]);
            });
            const name = isValidPersonName(doc.name) ? normalizeNameKey(doc.name) : '';
            return { emails: [...emails], phones: [...phones], usernames: [...usernames], fbIds: [...fbIds], name };
        };

        const createEmptyMatchIndex = () => ({ byEmail: {}, byPhone: {}, byName: {}, byFbId: {}, byId: {} });

        const useLightweightMatchIndex = () => profileStoreMode || importState.identityMergeOnly || getArchiveCount() > 50000;

        const registerIdentityKeysInIndex = (index, docId, keys) => {
            keys.emails.forEach(e => { index.byEmail[e] = docId; });
            keys.phones.forEach(p => { index.byPhone[p] = docId; });
            if (keys.name) index.byName[keys.name] = docId;
            (keys.usernames || []).forEach(u => { index.byName[u] = docId; });
            (keys.fbIds || []).forEach(id => { index.byFbId[id] = docId; });
        };

        const buildMatchIndex = () => {
            const index = createEmptyMatchIndex();
            const light = useLightweightMatchIndex();
            dossiers.forEach(d => {
                if (d.isDefault) return;
                index.byId[d.id] = light ? d.id : d;
                const keys = collectIdentityKeys(d);
                keys.emails.forEach(e => { index.byEmail[e] = d.id; });
                keys.phones.forEach(p => { index.byPhone[p] = d.id; });
                if (keys.name) index.byName[keys.name] = d.id;
                (keys.usernames || []).forEach(u => { index.byName[u] = d.id; });
                (keys.fbIds || []).forEach(id => { index.byFbId[id] = d.id; });
            });
            return index;
        };

        const buildMatchIndexAsync = async (onProgress) => {
            const index = createEmptyMatchIndex();
            const light = useLightweightMatchIndex();
            if (profileStoreMode && typeof DeusProfileStore !== 'undefined') {
                let scanned = 0;
                const total = archiveProfileCount;
                await DeusProfileStore.iterate((doc) => {
                    if (!doc.isDefault) {
                        const migrated = migrateDossier(doc);
                        index.byId[migrated.id] = light ? migrated.id : migrated;
                        registerIdentityKeysInIndex(index, migrated.id, collectIdentityKeys(migrated));
                    }
                    scanned++;
                    if (onProgress && (scanned === 1 || scanned >= total || scanned % 40000 === 0)) {
                        onProgress(scanned, total);
                    }
                    return true;
                }, { yieldFn: yieldToMainThread });
                return index;
            }
            const chunk = 8000;
            const total = dossiers.length;
            for (let i = 0; i < total; i += chunk) {
                const end = Math.min(i + chunk, total);
                for (let j = i; j < end; j++) {
                    const d = dossiers[j];
                    if (d.isDefault) continue;
                    index.byId[d.id] = light ? d.id : d;
                    const keys = collectIdentityKeys(d);
                    keys.emails.forEach(e => { index.byEmail[e] = d.id; });
                    keys.phones.forEach(p => { index.byPhone[p] = d.id; });
                    if (keys.name) index.byName[keys.name] = d.id;
                    (keys.usernames || []).forEach(u => { index.byName[u] = d.id; });
                    (keys.fbIds || []).forEach(id => { index.byFbId[id] = d.id; });
                }
                if (onProgress && (i === 0 || end >= total || end % 40000 === 0)) {
                    onProgress(end, total);
                }
                if (end < total) await yieldToMainThread();
            }
            return index;
        };

        const shouldSkipFullMatchIndexBuild = () => {
            const rowsTotal = importState.pipelineMeta?.rowsTotal || 0;
            return importState.identityMergeOnly
                || getArchiveCount() > 100000
                || rowsTotal > 250000;
        };

        const buildMatchIndexForImport = async (onProgress) => {
            if (shouldSkipFullMatchIndexBuild()) {
                const idx = createEmptyMatchIndex();
                idx.chunked = true;
                return idx;
            }
            const archiveTotal = getArchiveCount();
            if (archiveTotal > 50000 || profileStoreMode) {
                return buildMatchIndexAsync(onProgress);
            }
            return buildMatchIndex();
        };

        const registerDossierInIndex = (index, doc) => {
            index.byId[doc.id] = useLightweightMatchIndex() ? doc.id : doc;
            registerIdentityKeysInIndex(index, doc.id, collectIdentityKeys(doc));
        };

        const resolveDossierFromIndex = (index, id) => {
            const hit = index.byId?.[id];
            if (!hit) return null;
            if (typeof hit === 'string') return resolveProfileSync(hit) || null;
            return hit;
        };

        const findMatchingDossier = (record, index, opts = {}) => {
            const identityOnly = opts.identityOnly ?? importState.identityMergeOnly;
            const mk = record.matchKeys || {};
            const emails = [...(mk.emails || []), ...(record.customFields || []).filter(f => String(f.value || '').includes('@')).map(f => f.value)];
            for (const e of emails) {
                const id = index.byEmail[normalizeEmail(e)];
                if (id) return resolveDossierFromIndex(index, id);
            }
            for (const p of (mk.phones || [])) {
                const id = index.byPhone[normalizePhone(p)];
                if (id) return resolveDossierFromIndex(index, id);
            }
            for (const fb of (mk.fbIds || [])) {
                const id = index.byFbId[String(fb).replace(/\D/g, '')];
                if (id) return resolveDossierFromIndex(index, id);
            }
            for (const f of (record.customFields || [])) {
                if (/facebook/i.test(String(f.title)) && /id/i.test(String(f.title))) {
                    const id = index.byFbId[String(f.value).replace(/\D/g, '')];
                    if (id) return resolveDossierFromIndex(index, id);
                }
            }
            if (identityOnly) return null;
            for (const u of (mk.usernames || [])) {
                const key = normalizeNameKey(u);
                if (key && index.byName[key]) return resolveDossierFromIndex(index, index.byName[key]);
            }
            const nameKey = normalizeNameKey(mk.name || record.name);
            if (nameKey && isValidPersonName(record.name) && index.byName[nameKey]) {
                return resolveDossierFromIndex(index, index.byName[nameKey]);
            }
            return null;
        };

        const getRecordDisplayName = (record) => {
            if (record.name && isValidPersonName(record.name)) return String(record.name).trim();
            const mk = record.matchKeys || {};
            if (mk.name && isValidPersonName(mk.name)) return String(mk.name).trim();
            for (const u of (mk.usernames || [])) {
                if (isValidPersonName(u)) return String(u).trim();
            }
            const cf = record.customFields || [];
            const username = cf.find(f => /username|login|handle|user.?name/i.test(String(f.title || '')));
            if (username?.value && isValidPersonName(username.value)) return String(username.value).trim();
            const rawLine = record.dbSource?.rawLine || record.dbSource?.row?._rawLine || record.dbSource?.unmapped?._rawLine;
            if (rawLine) {
                const parsed = parseCompositeIdentityLine(String(rawLine));
                if (parsed?.name && isValidPersonName(parsed.name)) return parsed.name.trim();
            }
            for (const e of (mk.emails || [])) {
                if (String(e).includes('@')) {
                    const local = String(e).split('@')[0];
                    if (local.length >= 2 && /[a-zA-Z]/.test(local)) return local;
                }
            }
            const email = cf.find(f => String(f.value || '').includes('@'));
            if (email?.value) {
                const local = String(email.value).split('@')[0];
                if (isValidPersonName(local)) return local;
            }
            return '';
        };

        const mergeMatchKeys = (existing, incoming) => {
            const out = {
                emails: [],
                phones: [],
                usernames: [],
                fbIds: [],
                name: ''
            };
            const addUnique = (arr, vals, norm) => {
                (vals || []).forEach(v => {
                    const key = norm(v);
                    if (!key || arr.some(x => norm(x) === key)) return;
                    arr.push(v);
                });
            };
            addUnique(out.emails, [...(existing?.emails || []), ...(incoming?.emails || [])], normalizeEmail);
            addUnique(out.phones, [...(existing?.phones || []), ...(incoming?.phones || [])], normalizePhone);
            addUnique(out.usernames, [...(existing?.usernames || []), ...(incoming?.usernames || [])], normalizeNameKey);
            addUnique(out.fbIds, [...(existing?.fbIds || []), ...(incoming?.fbIds || [])], s => String(s).replace(/\D/g, ''));
            out.name = isValidPersonName(incoming?.name) ? incoming.name : (existing?.name || incoming?.name || '');
            return out;
        };

        const mergeScalar = (existing, incoming) => {
            if (!incoming || !String(incoming).trim()) return existing || '';
            if (!existing || !String(existing).trim()) return String(incoming).trim();
            if (String(existing).trim() === String(incoming).trim()) return existing;
            return existing;
        };

        const mergeCustomFields = (existing, incoming, cap = 0) => {
            const list = (existing || []).map(f => ({ ...f }));
            (incoming || []).forEach(f => {
                if (cap > 0 && list.length >= cap) return;
                if (!f || !String(f.value || '').trim()) return;
                const title = String(f.title || 'Field').trim();
                const value = String(f.value).trim();
                const idx = list.findIndex(x => x.title.toLowerCase() === title.toLowerCase());
                if (idx >= 0) {
                    if (list[idx].value !== value && !list[idx].value.includes(value)) {
                        list[idx].value = list[idx].value ? list[idx].value + ' · ' + value : value;
                    }
                } else {
                    list.push({ id: uid(), title, value });
                }
            });
            return cap > 0 ? list.slice(0, cap) : list;
        };

        const mergeLinks = (existing, incoming) => {
            const list = (existing || []).map(l => ({ ...l }));
            (incoming || []).forEach(l => {
                if (!l || !String(l.url || '').trim()) return;
                const url = String(l.url).trim();
                if (!list.some(x => x.url === url)) {
                    list.push({ id: uid(), url, label: l.label || '' });
                }
            });
            return list;
        };

        const mergeTags = (existing, incoming) => {
            const set = new Set(parseTags(existing));
            parseTags(incoming).forEach(t => set.add(t));
            if (!set.has('Imported')) set.add('Imported');
            return [...set];
        };

        const mergeDossierRecord = (existing, incoming, fast = false) => {
            const merged = { ...existing };
            const scalars = ['codename','occupation','aliases','dob','nationality','location','website','contact','height','weight','eyeColor','hairColor','capabilities','affiliations','techStack','mission','intelligence','bio'];
            scalars.forEach(k => { merged[k] = mergeScalar(existing[k], incoming[k]); });
            if (isValidPersonName(incoming.name) && !isValidPersonName(existing.name)) {
                merged.name = incoming.name;
            } else if (isValidPersonName(incoming.name) && isValidPersonName(existing.name)) {
                merged.name = existing.name;
            } else {
                merged.name = isValidPersonName(existing.name) ? existing.name : (incoming.name || existing.name);
            }
            if (incoming.type && incoming.type !== 'person' && existing.type === 'person' && !existing.isDefault) {
                merged.type = incoming.type;
            }
            const fieldCap = fast ? IMPORT_FAST_CUSTOM_FIELD_CAP : 0;
            merged.customFields = mergeCustomFields(existing.customFields, incoming.customFields, fieldCap);
            merged.links = fast
                ? mergeLinks(existing.links, incoming.links).slice(0, 12)
                : mergeLinks(existing.links, incoming.links);
            merged.tags = mergeTags(existing.tags, incoming.tags);
            merged.matchKeys = mergeMatchKeys(existing.matchKeys, incoming.matchKeys);
            merged.dbSource = mergeDbSource(existing.dbSource, incoming.dbSource);
            delete merged._meta;
            if (!fast) {
                const extras = [];
                scalars.forEach(k => {
                    if (incoming[k] && existing[k] && String(incoming[k]).trim() !== String(existing[k]).trim() && !merged.customFields.some(f => f.value.includes(String(incoming[k])))) {
                        extras.push({ id: uid(), title: 'Alt: ' + k, value: String(incoming[k]).trim() });
                    }
                });
                if (extras.length) merged.customFields = mergeCustomFields(merged.customFields, extras);
                return enrichPersonDossier(migrateDossier(merged));
            }
            return merged;
        };

        const createDossierFromRecord = (record, fast = false) => {
            const tags = mergeTags([], record.tags || []);
            let contact = record.contact || '';
            const emailField = (record.customFields || []).find(f => /email/i.test(String(f.title || '')) && String(f.value || '').includes('@'));
            if (!contact && emailField) contact = String(emailField.value).trim();
            const doc = {
                id: 'dossier_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7),
                type: ['person','business','ai','organization','project'].includes(record.type) ? record.type : 'person',
                name: String(record.name || 'Unknown Subject').trim(),
                codename: record.codename || '',
                status: record.status || 'Imported',
                tags,
                occupation: record.occupation || '',
                aliases: record.aliases || '',
                dob: record.dob || '',
                nationality: record.nationality || '',
                location: record.location || '',
                website: record.website || '',
                contact: contact,
                matchKeys: mergeMatchKeys(null, record.matchKeys || {}),
                height: record.height || '',
                weight: record.weight || '',
                eyeColor: record.eyeColor || '',
                hairColor: record.hairColor || '',
                capabilities: record.capabilities || '',
                affiliations: record.affiliations || '',
                techStack: record.techStack || '',
                mission: record.mission || '',
                intelligence: record.intelligence || '',
                bio: record.bio || '',
                profileImage: '',
                gallery: [],
                customFields: (record.customFields || []).filter(f => f && f.value).slice(0, IMPORT_FAST_CUSTOM_FIELD_CAP).map(f => ({ id: uid(), title: f.title || 'Field', value: String(f.value) })),
                links: (record.links || []).filter(l => l && l.url).map(l => ({ id: uid(), url: String(l.url), label: l.label || '' })),
                videos: [],
                files: [],
                dbSource: record.dbSource || null,
                searchText: record.searchText || '',
                createdAt: Date.now()
            };
            if (fast) {
                if (!Array.isArray(doc.customFields)) doc.customFields = [];
                if (!Array.isArray(doc.links)) doc.links = [];
                if (!Array.isArray(doc.tags)) doc.tags = parseTags(doc.tags);
                return doc;
            }
            return enrichPersonDossier(migrateDossier(doc));
        };

        const parseExtractionJson = (text) => {
            if (!text) return [];
            let raw = text.trim();
            const fence = raw.match(/```(?:json)?\s*([\s\S]*?)```/);
            if (fence) raw = fence[1].trim();
            const start = raw.indexOf('{');
            const end = raw.lastIndexOf('}');
            if (start >= 0 && end > start) raw = raw.slice(start, end + 1);
            try {
                const parsed = JSON.parse(raw);
                return Array.isArray(parsed.records) ? parsed.records : [];
            } catch (e) {
                console.error('Import JSON parse failed', e, raw.slice(0, 200));
                return [];
            }
        };

        // Docs AI model settings (shared with main Deus via localStorage)
        const DOCS_AI_PROVIDERS = [
            { id: 'gemini', name: 'Google Gemini', models: ['gemini-2.5-flash', 'gemini-2.5-pro'] },
            { id: 'openai', name: 'OpenAI', models: ['gpt-4o', 'gpt-4o-mini', 'o1-mini', 'o3-mini'] },
            { id: 'anthropic', name: 'Anthropic Claude', models: ['claude-3-5-sonnet-20241022', 'claude-3-5-haiku-20241022'] },
            { id: 'groq', name: 'Groq', models: ['llama3-8b-8192', 'mixtral-8x7b-32768'] }
        ];
        const DOCS_PROVIDER_LABELS = { gemini: 'Gemini', openai: 'OpenAI', anthropic: 'Claude', groq: 'Groq', local: 'Local' };

        let docsAiProvider = localStorage.getItem('deus_ai_provider') || 'gemini';
        let docsAiModel = localStorage.getItem('deus_ai_model') || 'gemini-2.5-flash';
        let docsLocalModels = [];
        const docsTreeExpandedStates = {
            api: docsAiProvider !== 'local',
            local: docsAiProvider === 'local',
            gemini: docsAiProvider === 'gemini',
            openai: docsAiProvider === 'openai',
            anthropic: docsAiProvider === 'anthropic',
            groq: docsAiProvider === 'groq'
        };

        const DOCS_CHEVRON = '<span class="chevron-icon"><svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3"><polyline points="9 18 15 12 9 6"/></svg></span>';
        const DOCS_CHECK = '<span class="selected-check-indicator"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.5"><polyline points="20 6 9 17 4 12"/></svg></span>';

        const shortModelName = (model) => {
            const m = String(model || '');
            if (m.length <= 18) return m;
            return m.slice(0, 16) + '…';
        };

        const updateDocsAiLabels = () => {
            const providerLabel = DOCS_PROVIDER_LABELS[docsAiProvider] || docsAiProvider;
            const badge = document.getElementById('docsAiModelBadge');
            const current = document.getElementById('docsAiCurrentLabel');
            const keyInput = document.getElementById('docsApiKeyInput');
            const keyRow = document.getElementById('docsApiKeyRow');
            if (badge) badge.textContent = `${providerLabel} · ${shortModelName(docsAiModel)}`;
            if (current) current.textContent = `${providerLabel} / ${docsAiModel}${docsAiProvider === 'local' ? ' (Ollama)' : ''}`;
            if (keyRow) keyRow.style.display = docsAiProvider === 'local' ? 'none' : '';
            if (keyInput && docsAiProvider !== 'local') {
                keyInput.value = localStorage.getItem(`deus_api_key_${docsAiProvider}`) || '';
                keyInput.placeholder = `API key for ${providerLabel}...`;
            }
        };

        const selectDocsAiModel = (provider, model) => {
            docsAiProvider = provider;
            docsAiModel = model;
            localStorage.setItem('deus_ai_provider', provider);
            localStorage.setItem('deus_ai_model', model);
            renderDocsAiTreeMenu();
            updateDocsAiLabels();
        };

        const scanDocsLocalModels = async () => {
            try {
                const res = await fetch('http://localhost:11434/api/tags', { signal: AbortSignal.timeout(4000) });
                if (!res.ok) throw new Error('Ollama unavailable');
                const data = await res.json();
                docsLocalModels = (data.models || []).map(m => ({ id: m.name, label: m.name + ' (Ollama)' }));
            } catch (e) {
                docsLocalModels = [{ id: '', label: 'Ollama offline — start localhost:11434', disabled: true }];
            }
            renderDocsAiTreeMenu();
        };

        const renderDocsAiTreeMenu = () => {
            const menu = document.getElementById('docsAiTreeMenu');
            if (!menu) return;
            menu.innerHTML = '';

            const apiNode = document.createElement('div');
            apiNode.className = 'tree-node';
            const apiHeader = document.createElement('div');
            apiHeader.className = 'tree-category-header' + (docsTreeExpandedStates.api ? ' open' : '');
            apiHeader.innerHTML = `<span>API Models</span>${DOCS_CHEVRON}`;
            apiHeader.onclick = (e) => { e.stopPropagation(); docsTreeExpandedStates.api = !docsTreeExpandedStates.api; renderDocsAiTreeMenu(); };
            const apiChildren = document.createElement('div');
            apiChildren.className = 'tree-children-container' + (docsTreeExpandedStates.api ? ' open' : '');

            DOCS_AI_PROVIDERS.forEach(provider => {
                const pNode = document.createElement('div');
                pNode.className = 'tree-node';
                const pHeader = document.createElement('div');
                pHeader.className = 'tree-provider-header' + (docsTreeExpandedStates[provider.id] ? ' open' : '');
                pHeader.innerHTML = `<span>${provider.name}</span>${DOCS_CHEVRON}`;
                pHeader.onclick = (e) => { e.stopPropagation(); docsTreeExpandedStates[provider.id] = !docsTreeExpandedStates[provider.id]; renderDocsAiTreeMenu(); };
                const pChildren = document.createElement('div');
                pChildren.className = 'tree-children-container' + (docsTreeExpandedStates[provider.id] ? ' open' : '');
                provider.models.forEach(model => {
                    const item = document.createElement('div');
                    item.className = 'tree-leaf-item' + (docsAiModel === model && docsAiProvider === provider.id ? ' selected' : '');
                    item.innerHTML = docsAiModel === model && docsAiProvider === provider.id
                        ? `<span>${model}</span>${DOCS_CHECK}` : model;
                    item.onclick = (e) => { e.stopPropagation(); docsTreeExpandedStates.api = true; docsTreeExpandedStates[provider.id] = true; selectDocsAiModel(provider.id, model); };
                    pChildren.appendChild(item);
                });
                pNode.appendChild(pHeader);
                pNode.appendChild(pChildren);
                apiChildren.appendChild(pNode);
            });
            apiNode.appendChild(apiHeader);
            apiNode.appendChild(apiChildren);
            menu.appendChild(apiNode);

            const localNode = document.createElement('div');
            localNode.className = 'tree-node';
            const localHeader = document.createElement('div');
            localHeader.className = 'tree-category-header' + (docsTreeExpandedStates.local ? ' open' : '');
            localHeader.innerHTML = `<span>Local Models</span>${DOCS_CHEVRON}`;
            localHeader.onclick = (e) => {
                e.stopPropagation();
                docsTreeExpandedStates.local = !docsTreeExpandedStates.local;
                if (docsTreeExpandedStates.local && !docsLocalModels.length) scanDocsLocalModels();
                else renderDocsAiTreeMenu();
            };
            const localChildren = document.createElement('div');
            localChildren.className = 'tree-children-container' + (docsTreeExpandedStates.local ? ' open' : '');
            if (!docsLocalModels.length) {
                const info = document.createElement('div');
                info.className = 'tree-local-leaf-item';
                info.style.opacity = '0.6';
                info.style.fontStyle = 'italic';
                info.textContent = 'Expand to scan Ollama...';
                localChildren.appendChild(info);
            } else {
                docsLocalModels.forEach(model => {
                    const item = document.createElement('div');
                    if (model.disabled) {
                        item.className = 'tree-local-leaf-item';
                        item.style.opacity = '0.55';
                        item.style.fontStyle = 'italic';
                        item.style.cursor = 'default';
                        item.textContent = model.label;
                        localChildren.appendChild(item);
                        return;
                    }
                    const sel = docsAiProvider === 'local' && docsAiModel === model.id;
                    item.className = 'tree-local-leaf-item' + (sel ? ' selected' : '');
                    item.innerHTML = sel ? `<span>${model.label}</span>${DOCS_CHECK}` : model.label;
                    item.onclick = (e) => { e.stopPropagation(); docsTreeExpandedStates.local = true; selectDocsAiModel('local', model.id); };
                    localChildren.appendChild(item);
                });
            }
            localNode.appendChild(localHeader);
            localNode.appendChild(localChildren);
            menu.appendChild(localNode);
        };

        window.toggleDocsAiSettings = (e) => {
            e?.stopPropagation();
            const panel = document.getElementById('docsAiSettingsPanel');
            const btn = document.getElementById('docsAiSettingsBtn');
            if (!panel) return;
            const open = panel.classList.contains('hidden');
            panel.classList.toggle('hidden', !open);
            btn?.classList.toggle('open', open);
            if (open) {
                renderDocsAiTreeMenu();
                updateDocsAiLabels();
            }
        };

        document.getElementById('docsApiKeyInput')?.addEventListener('input', (e) => {
            const key = e.target.value.trim();
            localStorage.setItem(`deus_api_key_${docsAiProvider}`, key);
        });

        document.addEventListener('click', (e) => {
            const wrap = document.querySelector('.docs-ai-settings-wrap');
            const panel = document.getElementById('docsAiSettingsPanel');
            const btn = document.getElementById('docsAiSettingsBtn');
            if (!wrap || !panel || panel.classList.contains('hidden')) return;
            if (!wrap.contains(e.target)) {
                panel.classList.add('hidden');
                btn?.classList.remove('open');
            }
        });

        window.addEventListener('storage', (e) => {
            if (e.key === 'deus_ai_provider' || e.key === 'deus_ai_model') {
                docsAiProvider = localStorage.getItem('deus_ai_provider') || 'gemini';
                docsAiModel = localStorage.getItem('deus_ai_model') || 'gemini-2.5-flash';
                renderDocsAiTreeMenu();
                updateDocsAiLabels();
            }
        });

        renderDocsAiTreeMenu();
        updateDocsAiLabels();

        const getDocsAiConfig = () => ({
            provider: docsAiProvider,
            model: docsAiModel,
            apiKey: localStorage.getItem(`deus_api_key_${docsAiProvider}`) || ''
        });

        const checkOllamaAvailable = async () => {
            try {
                const res = await fetch('http://localhost:11434/api/tags', { signal: AbortSignal.timeout(4000) });
                return res.ok;
            } catch (e) {
                return false;
            }
        };

        const callDocsAi = async (systemPrompt, userContent, signal) => {
            const { provider, model, apiKey } = getDocsAiConfig();
            if (provider === 'local') {
                let res;
                try {
                    res = await fetch('http://localhost:11434/api/chat', {
                        method: 'POST',
                        signal,
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                            model: model || 'llama3',
                            messages: [{ role: 'system', content: systemPrompt }, { role: 'user', content: userContent }],
                            stream: false,
                            format: 'json'
                        })
                    });
                } catch (e) {
                    throw new Error('Cannot reach Ollama at localhost:11434. Start Ollama or switch to an API model in AI settings.');
                }
                if (!res.ok) {
                    let detail = '';
                    try { detail = (await res.json())?.error || ''; } catch (_) {}
                    throw new Error(detail || `Ollama request failed (${res.status}). Check that model "${model}" is installed.`);
                }
                const data = await res.json();
                return data.message?.content || '';
            }
            if (provider === 'gemini') {
                if (!apiKey) throw new Error('Gemini API key required. Configure in Deus main page settings.');
                const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`, {
                    method: 'POST',
                    signal,
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        systemInstruction: { parts: [{ text: systemPrompt }] },
                        contents: [{ role: 'user', parts: [{ text: userContent }] }],
                        generationConfig: { temperature: 0.1, maxOutputTokens: 8192 }
                    })
                });
                const data = await res.json();
                if (data.error) throw new Error(data.error.message || 'Gemini API error');
                return data.candidates?.[0]?.content?.parts?.[0]?.text || '';
            }
            if (provider === 'anthropic') {
                if (!apiKey) throw new Error('Anthropic API key required. Configure in Deus main page settings.');
                const res = await fetch('https://api.anthropic.com/v1/messages', {
                    method: 'POST',
                    signal,
                    headers: {
                        'Content-Type': 'application/json',
                        'x-api-key': apiKey,
                        'anthropic-version': '2023-06-01',
                        'anthropic-dangerous-direct-browser-access': 'true'
                    },
                    body: JSON.stringify({
                        model,
                        max_tokens: 8192,
                        system: systemPrompt,
                        messages: [{ role: 'user', content: userContent }]
                    })
                });
                const data = await res.json();
                if (data.error) throw new Error(data.error.message || 'Anthropic API error');
                return data.content?.[0]?.text || '';
            }
            if (!apiKey) throw new Error('API key required. Configure in Deus main page settings.');
            const urls = { openai: 'https://api.openai.com/v1/chat/completions', groq: 'https://api.groq.com/openai/v1/chat/completions' };
            const res = await fetch(urls[provider] || urls.openai, {
                method: 'POST',
                signal,
                headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${apiKey}` },
                body: JSON.stringify({
                    model,
                    temperature: 0.1,
                    max_tokens: 8192,
                    messages: [{ role: 'system', content: systemPrompt }, { role: 'user', content: userContent }],
                    response_format: provider === 'openai' ? { type: 'json_object' } : undefined
                })
            });
            const data = await res.json();
            if (data.error) throw new Error(data.error.message || 'API error');
            return data.choices?.[0]?.message?.content || '';
        };

        const updateImportUi = () => {
            if (isImportWorkflowDismissed()) {
                setImportBarVisible(false);
                return;
            }
            const bar = document.getElementById('importProgressBar');
            const status = document.getElementById('importStatus');
            const stats = document.getElementById('importStats');
            const pauseBtn = document.getElementById('importPauseBtn');
            const stopBtn = document.getElementById('importStopBtn');
            const dismissBtn = document.getElementById('importDismissBtn');
            const fileEl = document.getElementById('importFileName');
            const barEl = document.getElementById('importBar');
            const titleEl = document.getElementById('importBarTitle');

            if (importState.phase === 'analyzing' || importState.phase === 'awaiting_config'
                || importState.phase === 'awaiting_analysis_file' || importState.phase === 'awaiting_pattern_config'
                || isImportPatternConfigPending()) {
                const pct = importState.analysisProgress ?? (importState.phase === 'awaiting_pattern_config' ? 100 : 0);
                const patternPending = isImportPatternConfigPending();
                const center = document.getElementById('importBarCenter');
                const spinner = document.getElementById('importAnalysisSpinner');
                if (center) center.classList.add('is-analysis');
                if (bar) bar.style.width = (patternPending ? 100 : pct) + '%';
                if (fileEl) {
                    fileEl.textContent = importState.fileName || '—';
                    fileEl.title = importState.fileName || '';
                }
                if (titleEl) {
                    titleEl.textContent = patternPending
                        ? 'New pattern'
                        : (importState.phase === 'awaiting_config'
                            ? 'Analysis'
                            : (importState.phase === 'analyzing'
                                ? 'Analysis'
                                : (importState.phase === 'awaiting_analysis_file' ? 'Analysis paused' : 'Analysis')));
                }
                if (status) {
                    status.classList.add('hidden');
                    importState.statusMessage = importState.analysisLabel || importState.statusMessage || '';
                }
                if (spinner) {
                    const showConfigure = patternPending;
                    const showAnalysisSpinner = importState.phase === 'analyzing';
                    const showWaitingSpinner = showConfigure;
                    spinner.classList.toggle('hidden', !(showAnalysisSpinner || showWaitingSpinner));
                    spinner.classList.toggle('is-analyzing', showAnalysisSpinner);
                    spinner.classList.toggle('is-waiting', showWaitingSpinner && !patternPending);
                    spinner.classList.toggle('is-pattern-waiting', showWaitingSpinner && patternPending);
                    spinner.title = patternPending
                        ? 'Save pattern & continue import'
                        : (showWaitingSpinner
                            ? 'Waiting for you to configure field mapping'
                            : (importState.analysisLabel || 'Analyzing…'));
                }
                const configureBtn = document.getElementById('importConfigureBtn');
                if (configureBtn) {
                    const showConfigure = patternPending
                        || (importState.phase === 'awaiting_config' && importConfigState.schema);
                    configureBtn.classList.toggle('hidden', !showConfigure);
                    configureBtn.classList.toggle('is-ready', showConfigure && !patternPending);
                    configureBtn.classList.toggle('is-pattern-ready', showConfigure && patternPending);
                    configureBtn.textContent = patternPending
                        ? 'Save pattern & continue'
                        : (importConfigState.mode === 'mid_import'
                            ? 'Configure pattern'
                            : 'Configure mapping');
                    configureBtn.title = showConfigure
                        ? (patternPending
                            ? 'Save this pattern mapping and resume import'
                            : 'Click to review and confirm field mapping before import')
                        : '';
                }
                if (stats) {
                    const sig = importConfigState.patternSignature || importState.patternGate?.signature || '';
                    const analysisText = importState.analysisLabel || importState.statusMessage || (
                        patternPending
                            ? `Pattern ${sig ? sig + ' · ' : ''}mapping ready`
                            : (importState.phase === 'awaiting_analysis_file'
                                ? 'Re-attach the same file to continue analysis.'
                                : (importState.phase === 'awaiting_config'
                                    ? 'Field mapping ready'
                                    : 'Analyzing file structure…'))
                    );
                    const short = analysisText.length > 44 ? `${analysisText.slice(0, 41)}…` : analysisText;
                    const statsText = patternPending
                        ? `Pattern · ${short}`
                        : (importState.phase === 'awaiting_config'
                            ? `Ready · ${short}`
                            : `${pct}% · ${short}`);
                    setImportStatsText(statsText, { animate: importState.phase === 'analyzing' });
                }
                if (pauseBtn) pauseBtn.classList.add('hidden');
                if (stopBtn) stopBtn.classList.remove('hidden');
                if (dismissBtn) {
                    dismissBtn.classList.remove('hidden');
                }
                if (barEl) {
                    barEl.classList.toggle('analyzing', importState.phase === 'analyzing');
                    barEl.classList.toggle('analysis-done', importState.phase === 'awaiting_config' && !patternPending);
                    barEl.classList.toggle('pattern-needed', patternPending);
                    barEl.classList.toggle('awaiting_file', importState.phase === 'awaiting_analysis_file');
                    barEl.classList.remove('done', 'stopped', 'error');
                }
                const reattachBtn = document.getElementById('importReattachBtn');
                if (reattachBtn) {
                    reattachBtn.classList.toggle('hidden', importState.phase !== 'awaiting_analysis_file');
                }
                return;
            }

            if (titleEl) titleEl.textContent = 'Import';
            if (titleEl && importState.phase === 'error' && importState.analysisLabel) {
                titleEl.textContent = 'Analysis failed';
            }
            document.getElementById('importBarCenter')?.classList.remove('is-analysis');
            document.getElementById('importAnalysisSpinner')?.classList.add('hidden');
            barEl?.classList.remove('analyzing', 'analysis-done', 'pattern-needed');

            if (importState.phase === 'done') {
                if (bar) bar.style.width = '100%';
                if (fileEl) {
                    fileEl.textContent = importState.fileName || '—';
                    fileEl.title = importState.fileName || '';
                }
                if (titleEl) titleEl.textContent = 'Complete';
                if (stats) setImportStatsText('Done', { animate: false });
                if (pauseBtn) pauseBtn.classList.add('hidden');
                if (stopBtn) stopBtn.classList.add('hidden');
                if (dismissBtn) dismissBtn.classList.remove('hidden');
                if (status) {
                    status.classList.remove('hidden');
                    const doneText = importState.statusMessage || 'Task completed successfully.';
                    setImportStatusMessage(doneText, { animate: false, active: false });
                }
                document.getElementById('importConfigureBtn')?.classList.add('hidden');
                document.getElementById('importReattachBtn')?.classList.add('hidden');
                if (barEl) {
                    barEl.classList.add('done');
                    barEl.classList.remove('stopped', 'error', 'awaiting_file');
                }
                return;
            }

            const pct = importState.fileSize
                ? Math.min(100, Math.round((importState.bytesProcessed / importState.fileSize) * 100))
                : (importState.totalChunks ? Math.round((importState.currentChunk / importState.totalChunks) * 100) : 0);

            if (bar) bar.style.width = pct + '%';
            if (fileEl) {
                fileEl.textContent = importState.fileName || '—';
                fileEl.title = importState.fileName || '';
            }
            if (stats) {
                const fmt = importState.formatLabel && importState.formatLabel !== 'Text' ? `${importState.formatLabel} · ` : '';
                const rowsTotal = importState.pipelineMeta?.rowsTotal || importState.pipelineMeta?.totalRows;
                const schemaRowsDone = importState.pipelineMeta?.schemaStreamState?.rowsDone ?? importState.pipelineMeta?.rowOffset;
                const rowsDone = importState.pipelineMeta?.cursors?.reduce((s, c) => s + (c.rowsDone || 0), 0);
                let statsText = '—';
                if (schemaRowsDone != null && rowsTotal) {
                    statsText = `${fmt}${Number(schemaRowsDone).toLocaleString()}/${Number(rowsTotal).toLocaleString()} rows · +${importState.recordsCreated} · ↺${importState.recordsMerged}`;
                } else if (rowsTotal && rowsDone != null && importState.pipelineMeta?.keyset) {
                    statsText = `${fmt}${rowsDone.toLocaleString()}/${Number(rowsTotal).toLocaleString()} rows · +${importState.recordsCreated} · ↺${importState.recordsMerged}`;
                } else if (importState.totalChunks) {
                    statsText = `${fmt}${importState.currentChunk}/${importState.totalChunks} · +${importState.recordsCreated} · ↺${importState.recordsMerged}`;
                }
                setImportStatsText(statsText, { animate: importState.running });
            }
            if (pauseBtn) {
                const bgActive = isBackgroundRunnerActive();
                const canPause = importState.running && !bgActive;
                const canResume = !bgActive && !importState.running && (
                    importState.phase === 'paused' ||
                    importState.phase === 'awaiting_file' ||
                    importState.phase === 'error' ||
                    importState.phase === 'extracting' ||
                    importState.phase === 'awaiting_pattern_config'
                );
                pauseBtn.textContent = (importState.paused || importState.phase === 'paused' || importState.phase === 'awaiting_file' || importState.phase === 'error' || importState.phase === 'extracting' || importState.phase === 'awaiting_pattern_config') ? 'Resume' : 'Pause';
                pauseBtn.classList.toggle('hidden', !(canPause || canResume));
            }
            if (stopBtn) {
                const bgActive = isBackgroundRunnerActive();
                stopBtn.classList.toggle('hidden', bgActive || importState.phase === 'done');
            }
            if (dismissBtn) dismissBtn.classList.toggle('hidden', isBackgroundRunnerActive());
            const reattachBtn = document.getElementById('importReattachBtn');
            if (reattachBtn) {
                reattachBtn.classList.toggle('hidden', isBackgroundRunnerActive() || importState.running || !(
                    importState.phase === 'awaiting_file' ||
                    importState.phase === 'paused' ||
                    importState.phase === 'error' ||
                    importState.phase === 'extracting' ||
                    importState.phase === 'awaiting_pattern_config'
                ));
            }
            if (status) {
                status.classList.remove('hidden');
                if (!importState.running) {
                    const guide = importState.statusMessage || getImportResumeStatusMessage();
                    if (guide) setImportStatusMessage(guide, { animate: false, active: false });
                } else {
                    applyImportStatusActiveState(status, true);
                }
            }
            if (status && importState.phase === 'error' && importState.analysisLabel) {
                setImportStatusMessage(importState.analysisLabel, { animate: false, active: false });
            }
            document.getElementById('importConfigureBtn')?.classList.add('hidden');
            if (barEl) {
                barEl.classList.toggle('done', importState.phase === 'done');
                barEl.classList.toggle('stopped', importState.phase === 'stopped');
                barEl.classList.toggle('error', importState.phase === 'error');
                barEl.classList.toggle('awaiting_file', importState.phase === 'awaiting_file');
            }
            refreshImportArchiveSyncProgress();
        };

        let importCompletionDismissTimer = null;
        const IMPORT_COMPLETION_DISMISS_MS = 4000;

        const clearImportCompletionDismissTimer = () => {
            if (importCompletionDismissTimer) {
                clearTimeout(importCompletionDismissTimer);
                importCompletionDismissTimer = null;
            }
        };

        const showImportTaskCompletionNotice = (message, { autoDismissMs = IMPORT_COMPLETION_DISMISS_MS } = {}) => {
            clearImportCompletionDismissTimer();
            const barEl = document.getElementById('importBar');
            const bar = document.getElementById('importProgressBar');
            const titleEl = document.getElementById('importBarTitle');
            const stats = document.getElementById('importStats');
            const pauseBtn = document.getElementById('importPauseBtn');
            const stopBtn = document.getElementById('importStopBtn');
            const dismissBtn = document.getElementById('importDismissBtn');
            const configureBtn = document.getElementById('importConfigureBtn');

            setImportBarVisible(true);
            barEl?.classList.remove('minimized', 'analyzing', 'analysis-done', 'stopped', 'error', 'awaiting_file');
            barEl?.classList.add('done');
            document.getElementById('importBarCenter')?.classList.remove('is-analysis');
            document.getElementById('importAnalysisSpinner')?.classList.add('hidden');
            configureBtn?.classList.add('hidden');

            if (bar) bar.style.width = '100%';
            if (titleEl) titleEl.textContent = 'Complete';
            if (stats) setImportStatsText('Done', { animate: false });
            if (pauseBtn) pauseBtn.classList.add('hidden');
            if (stopBtn) stopBtn.classList.add('hidden');
            if (dismissBtn) dismissBtn.classList.remove('hidden');
            document.getElementById('importReattachBtn')?.classList.add('hidden');

            setImportStatusMessage(message, { animate: false, active: false });

            importCompletionDismissTimer = setTimeout(() => {
                importCompletionDismissTimer = null;
                dismissImportBar();
            }, autoDismissMs);
        };

        const setImportBarVisible = (show) => {
            const el = document.getElementById('importBar');
            if (!el) return;
            el.classList.toggle('hidden', !show);
            el.setAttribute('aria-hidden', show ? 'false' : 'true');
        };

        window.toggleImportBarMinimize = () => {
            const bar = document.getElementById('importBar');
            const btn = document.getElementById('importMinimizeBtn');
            bar?.classList.toggle('minimized');
            if (btn) btn.textContent = bar?.classList.contains('minimized') ? '+' : '−';
        };

        window.dismissImportBar = () => {
            closeImportWorkflowCompletely();
        };

        const closeImportWorkflowCompletely = () => {
            clearImportCompletionDismissTimer();
            importState.phase = 'idle';
            importState.stopped = true;
            importState.running = false;
            importState.paused = false;
            importState.abortController?.abort();
            importState.analysisAbortController?.abort();
            importState.abortController = null;
            importState.analysisAbortController = null;
            stopImportConfigProgressSimulation();
            stopImportUiPoll();
            stopRunnerLockHeartbeat();
            try { clearRunnerLock(IS_BACKGROUND_IMPORT ? 'background' : 'foreground'); } catch (e) { /* ignore */ }

            closeAllImportConfigRoleMenus();
            showImportConfigOverlay(false);

            clearImportJob();
            clearAnalysisJob();

            lastAnalysisStatusLabel = '';
            lastImportStatusMessage = '';
            lastImportStatsMessage = '';
            importState.statusMessage = '';
            importState.analysisLabel = '';
            importState.analysisProgress = 0;
            importState.sessionFile = null;
            importState.patternGate = null;

            importConfigState = {
                file: null, detected: null, schema: null, samples: [], sampleIndex: 0,
                mode: 'initial', patternSignature: null, schemaConfig: null, uncoveredKeys: []
            };

            setImportBarVisible(false);
            document.getElementById('importBar')?.classList.remove(
                'minimized', 'done', 'stopped', 'error', 'awaiting_file', 'analyzing', 'analysis-done', 'pattern-needed'
            );
            document.getElementById('importBarCenter')?.classList.remove('is-analysis');
            document.getElementById('importAnalysisSpinner')?.classList.add('hidden');
            document.getElementById('importConfigureBtn')?.classList.add('hidden');
            document.getElementById('importReattachBtn')?.classList.add('hidden');
        };

        const waitWhilePaused = () => new Promise(resolve => {
            const tick = () => {
                if (importState.stopped || isImportWorkflowDismissed()) return resolve();
                if (!importState.paused) return resolve();
                setTimeout(tick, 200);
            };
            tick();
        });

        const showImportOverlay = (show) => setImportBarVisible(show);

        window.toggleImportPause = async () => {
            recoverStaleImportRunningFlag();
            normalizeInterruptedImportJob();
            if (importState.running) {
                importState.paused = !importState.paused;
                importState.phase = importState.paused ? 'paused' : 'extracting';
                if (importState.paused) {
                    setImportStatusMessage('Import paused — press Resume to continue.', { animate: false, active: false });
                }
                saveImportJob();
                updateImportUi();
                return;
            }
            if (importState.phase === 'paused' || importState.phase === 'awaiting_file' || importState.phase === 'error'
                || importState.phase === 'extracting' || importState.phase === 'awaiting_pattern_config') {
                if (!ensureImportRunnerClaimForResume()) {
                    setImportStatusMessage('Import is running in another tab — close it or wait a few seconds, then press Resume.', { animate: false, active: false });
                    updateImportUi();
                    return;
                }
                importState.paused = false;
                importState.stopped = false;
                if (importState.phase === 'awaiting_pattern_config') {
                    importState.phase = 'extracting';
                }
                saveImportJob();
                if (importState.sessionFile && filesMatchJob(importState.sessionFile, loadImportJob())) {
                    const job = loadImportJob();
                    await resumeImportWithFile(importState.sessionFile, job);
                    return;
                }
                await tryResumeImportJob(true);
            }
        };

        window.stopImport = () => {
            closeImportWorkflowCompletely();
        };

        const updateImportArchivePagination = () => {
            if (docsView !== 'grid') return;
            refreshImportArchiveSyncProgress();
            const bar = document.getElementById('docsPagination');
            const info = document.getElementById('docsPageInfo');
            if (!bar || !info) return;
            bar.classList.remove('hidden');
            const total = getArchiveCount();
            if (requiresSearchToBrowse() || profileStoreMode) {
                info.textContent = `${total.toLocaleString()} profiles imported · search to view results`;
                return;
            }
            const startIndex = (gridPage - 1) * docsPageSize;
            const endIndex = Math.min(startIndex + docsPageSize, total);
            const totalPages = Math.max(1, Math.ceil(total / docsPageSize));
            if (total <= docsPageSize) {
                info.textContent = `${total.toLocaleString()} profile${total === 1 ? '' : 's'} · importing…`;
            } else {
                info.textContent = `Showing ${(startIndex + 1).toLocaleString()}–${endIndex.toLocaleString()} of ${total.toLocaleString()} profiles · Page ${gridPage.toLocaleString()} of ${totalPages.toLocaleString()} · importing…`;
            }
        };

        const scheduleImportArchiveUi = () => {
            const total = getArchiveCount();
            if (total - lastImportArchiveUiCount < 500) return;
            lastImportArchiveUiCount = total;
            requestAnimationFrame(() => {
                try { updateImportArchivePagination(); } catch (e) { /* UI update must not stop import */ }
            });
        };

        const registerRecordInIndex = (index, doc, record) => {
            index.byId[doc.id] = useLightweightMatchIndex() ? doc.id : doc;
            const mk = record?.matchKeys || {};
            (mk.emails || []).forEach(e => {
                const key = normalizeEmail(e);
                if (key) index.byEmail[key] = doc.id;
            });
            (mk.phones || []).forEach(p => {
                const key = normalizePhone(p);
                if (key.length >= 7) index.byPhone[key] = doc.id;
            });
            (mk.fbIds || []).forEach(id => {
                const key = String(id || '').replace(/\D/g, '');
                if (key.length >= 5) index.byFbId[key] = doc.id;
            });
            (mk.usernames || []).forEach(u => {
                const key = normalizeNameKey(u);
                if (key) index.byName[key] = doc.id;
            });
            const nameKey = normalizeNameKey(mk.name || doc.name);
            if (nameKey && isValidPersonName(doc.name)) index.byName[nameKey] = doc.id;
        };

        const processImportRecords = (records, matchIndex) => {
            const fast = !!importState.running;
            records.forEach(record => {
                try {
                    if (!record) return;
                    const name = getRecordDisplayName(record);
                    if (!name) return;
                    record.name = name;
                    importState.recordsFound++;
                    const existing = findMatchingDossier(record, matchIndex);
                    if (existing && !existing.isDefault) {
                        const merged = mergeDossierRecord(existing, record, fast);
                        Object.assign(existing, merged);
                        cacheProfileWorking(existing);
                        registerRecordInIndex(matchIndex, existing, record);
                        if (profileStoreMode) {
                            profileStorePending.push(compactDossierForStorage(existing));
                        }
                        importState.recordsMerged++;
                    } else {
                        const created = createDossierFromRecord(record, fast);
                        if (profileStoreMode) {
                            cacheProfileWorking(created);
                            profileStorePending.push(compactDossierForStorage(created));
                            archiveProfileCount++;
                        } else {
                            dossiers.push(created);
                        }
                        registerRecordInIndex(matchIndex, created, record);
                        importState.recordsCreated++;
                    }
                } catch (e) {
                    console.warn('Import record skipped', e);
                }
            });
            if (profileStoreMode) flushProfileStorePending().catch(() => {});
            if (importState.running) refreshImportArchiveSyncProgress();
            if (importState.running) {
                scheduleImportArchiveUi();
            } else {
                bumpFilteredList();
            }
        };

        const callDocsAiWithRetry = async (systemPrompt, userContent, signal) => {
            let lastErr;
            for (let attempt = 1; attempt <= IMPORT_CHUNK_MAX_RETRIES; attempt++) {
                try {
                    return await callDocsAi(systemPrompt, userContent, signal);
                } catch (e) {
                    lastErr = e;
                    if (e.name === 'AbortError') throw e;
                    if (attempt < IMPORT_CHUNK_MAX_RETRIES) {
                        await new Promise(r => setTimeout(r, 800 * attempt));
                    }
                }
            }
            throw lastErr;
        };

        const completeImportSuccess = async (statusEl) => {
            const created = importState.recordsCreated;
            const merged = importState.recordsMerged;
            const found = importState.recordsFound;
            const label = importState.formatLabel;

            importState.phase = 'done';
            importState.running = false;
            importState.sessionFile = null;
            importState.bytesProcessed = importState.fileSize;
            importState.statusMessage = `Task completed — ${label}: created ${Number(created).toLocaleString()}, merged ${Number(merged).toLocaleString()} from ${Number(found).toLocaleString()} entries.`;
            await clearImportJob();
            stopImportUiPoll();

            try { localStorage.setItem('deus_import_completed_at', String(Date.now())); } catch (e) { /* ignore */ }

            refreshArchiveSourceStatsAfterImport(importState.fileName, created + merged).catch(() => {});

            if (IS_BACKGROUND_IMPORT) return;

            if (docsView === 'grid') {
                invalidateListCaches();
                if (dossiers.length > SORT_ASYNC_THRESHOLD) {
                    warmSortedListAsync()
                        .then(() => scheduleRenderGrid({ force: true }))
                        .catch(() => scheduleRenderGrid({ force: true }));
                } else {
                    scheduleRenderGrid({ force: true });
                }
            }
        };

        const shouldSkipPeriodicImportSave = () => {
            return importState.running && getArchiveCount() >= 15000;
        };

        const executeImportLoop = async (file, startBatch = 0, detected = null) => {
            if (isImportWorkflowDismissed()) return;
            const cfg = getDocsAiConfig();
            recoverStaleImportRunningFlag();
            if (importState.running) return;
            if (!canClaimImportRunner()) {
                if (!isRunnerLockStale(getRunnerLock())) return;
                if (!IS_BACKGROUND_IMPORT) claimForegroundImportRunner();
            }

            importState.running = true;
            importState.abortController = new AbortController();

            const resumeRowsDone = importState.pipelineMeta?.schemaStreamState?.rowsDone
                || importState.pipelineMeta?.rowOffset
                || 0;
            const isFreshImport = startBatch === 0
                && resumeRowsDone === 0
                && (importState.recordsFound || 0) === 0
                && (importState.recordsCreated || 0) === 0;

            let pipeline = null;
            const statusEl = document.getElementById('importStatus');
            let recordsSinceChunkCommit = 0;
            const commitImportChunkIfNeeded = async () => {
                if (recordsSinceChunkCommit < IMPORT_RECORD_CHUNK_LIMIT) return;
                recordsSinceChunkCommit = 0;
                await flushProfileStorePending(true);
                await flushSaveData({ idbOnly: true });
                await yieldToMainThread();
                if (statusEl) {
                    setImportStatusMessage('Saved completed chunk. Continuing import…', { animate: false, active: true });
                }
                updateImportUi();
            };

            try {
                if (abortImportLoopIfClosed()) return;
                startRunnerLockHeartbeat();

            if (isFreshImport) {
                importState.currentChunk = 0;
                importState.bytesProcessed = 0;
                importState.recordsFound = 0;
                importState.recordsCreated = 0;
                importState.recordsMerged = 0;
            }

            importState.paused = false;
            if (abortImportLoopIfClosed()) return;
            importState.phase = 'extracting';
            clearImportCompletionDismissTimer();
            setImportBarVisible(true);
            document.getElementById('importBar')?.classList.remove('analyzing', 'analysis-done');
            document.getElementById('importBarCenter')?.classList.remove('is-analysis');
            document.getElementById('importAnalysisSpinner')?.classList.add('hidden');
            document.getElementById('importConfigureBtn')?.classList.add('hidden');
            document.getElementById('importStatus')?.classList.remove('hidden');
            saveImportJob();
                if (!detected && importState.fileFormat) {
                    detected = { format: importState.fileFormat, label: importState.formatLabel, importMode: importState.importMode };
                }
                if (!detected) detected = await detectDatabaseFormat(file);
                if (abortImportLoopIfClosed()) return;
                if (importState.schemaMapping) {
                    detected = getImportDetectedFromJob(null);
                }

                if (importState.schemaMapping && !importState.schemaConfig) {
                    const persisted = loadPersistedSchemaConfig(file);
                    importState.schemaConfig = persisted || createEmptySchemaConfig(importState.schemaMapping);
                } else if (importState.schemaConfig) {
                    const persisted = loadPersistedSchemaConfig(file);
                    if (persisted?.patterns) {
                        importState.schemaConfig = {
                            defaultSchema: importState.schemaConfig.defaultSchema || persisted.defaultSchema,
                            patterns: { ...persisted.patterns, ...(importState.schemaConfig.patterns || {}) }
                        };
                    }
                }

                const shouldRedetectFormat = !importState.schemaMapping
                    && importState.importMode === 'text'
                    && (importState.totalChunks || 0) > 150
                    && /\.(txt|csv|tsv)$/i.test(file?.name || importState.fileName || '');
                const resumeByte = importState.bytesProcessed
                    || (importState.currentChunk || 0) * (importState.pipelineMeta?.chunkByteSize || 32768);

                if (shouldRedetectFormat) {
                    const fresh = await detectDatabaseFormat(file);
                    const sniffed = fresh.importMode === 'structured' ? null : await sniffTextDelimAndColumns(file);
                    if (fresh.importMode === 'structured') {
                        detected = fresh;
                        importState.fileFormat = fresh.format;
                        importState.formatLabel = fresh.label;
                        importState.importMode = fresh.importMode;
                        importState.pipelineMeta = fresh.delim === DASH_FIELD_DELIM || fresh.format === 'txt'
                            ? {
                                mega: true,
                                textStreamState: { fileBytePos: resumeByte, partial: '', batchNum: 0 },
                                textColumns: fresh.columns,
                                textDelim: fresh.delim,
                                forceDirectMap: true,
                                headerSkipped: resumeByte > 0,
                                chunkByteSize: getImportChunkByteSize(file.size, true)
                            }
                            : {
                                streamState: { bytePos: resumeByte, partial: '', headerDone: resumeByte > 0, columns: fresh.columns, batchNum: 0 },
                                delim: fresh.delim,
                                hasHeader: fresh.hasHeader,
                                columns: fresh.columns,
                                forceDirectMap: true
                            };
                        startBatch = 0;
                        importState.currentChunk = 0;
                        saveImportJob();
                    } else if (sniffed || (importState.pipelineMeta?.chunkByteSize || 0) < 512 * 1024) {
                        detected = fresh;
                        importState.pipelineMeta = {
                            mega: true,
                            textStreamState: { fileBytePos: resumeByte, partial: '', batchNum: 0 },
                            textColumns: sniffed?.columns || importState.pipelineMeta?.textColumns || null,
                            textDelim: sniffed?.delim || importState.pipelineMeta?.textDelim || null,
                            headerSkipped: resumeByte > 0,
                            chunkByteSize: getImportChunkByteSize(file.size, true)
                        };
                        startBatch = 0;
                        importState.currentChunk = 0;
                        importState.totalChunks = planImportChunks(file.size, true).totalChunks;
                        importState.formatLabel = sniffed ? 'Columnar Text (fast)' : 'Plain Text (fast)';
                        saveImportJob();
                    }
                } else if (!importState.schemaMapping
                    && (importState.recordsFound || 0) === 0 && (importState.currentChunk || 0) <= 2
                    && (importState.importMode === 'text' || /\.(txt|csv|tsv)$/i.test(file?.name || importState.fileName || ''))) {
                    const fresh = await detectDatabaseFormat(file);
                    if (fresh.importMode !== importState.importMode || fresh.format !== importState.fileFormat) {
                        detected = fresh;
                        importState.fileFormat = fresh.format;
                        importState.formatLabel = fresh.label;
                        importState.importMode = fresh.importMode;
                        importState.pipelineMeta = null;
                        startBatch = 0;
                        importState.currentChunk = 0;
                        saveImportJob();
                    }
                }

                importState.identityMergeOnly = !!importState.schemaMapping
                    || getArchiveCount() > 50000
                    || importState.importMode === 'structured'
                    || (importState.totalChunks || 0) > 150
                    || file.size > 4 * 1024 * 1024;

                if (importState.pipelineMeta) {
                    importState.pipelineMeta = repairImportPipelineMeta(file, importState.pipelineMeta);
                }

                const pendingResumeMeta = importState.pipelineMeta
                    && (importState.pipelineMeta.schemaStreamState || importState.pipelineMeta.textStreamState || importState.pipelineMeta.streamState)
                    ? { ...importState.pipelineMeta }
                    : null;

                if (startBatch === 0 || !importState.pipelineMeta || pendingResumeMeta) {
                    setImportStatusMessage(`Building import pipeline for ${detected.label}…`, { active: true });
                    updateImportUi();
                    pipeline = await createImportPipeline(file, detected, pendingResumeMeta);
                    if (abortImportLoopIfClosed()) return;
                    importState.fileFormat = pipeline.format;
                    importState.formatLabel = pipeline.formatLabel || importState.formatLabel;
                    importState.importMode = pipeline.importMode;
                    importState.pipelineMeta = {
                        ...pipeline.pipelineMeta,
                        schemaConfig: importState.schemaConfig || pipeline.pipelineMeta?.schemaConfig,
                        textColumns: pendingResumeMeta?.textColumns || pipeline.pipelineMeta?.textColumns,
                        textDelim: pendingResumeMeta?.textDelim || pipeline.pipelineMeta?.textDelim,
                        headerSkipped: resumeByte > 0 || pendingResumeMeta?.headerSkipped
                    };
                    importState.totalChunks = pipeline.totalBatches;
                    importState.chunkByteSize = pipeline.batchSize || pipeline.chunkByteSize || IMPORT_ROW_BATCH_SIZE;
                    saveImportJob();
                } else {
                    const oldMeta = { ...importState.pipelineMeta };
                    const oldBatchSize = oldMeta.batchSize || 25;
                    pipeline = await createImportPipeline(file, detected, oldMeta);
                    if (abortImportLoopIfClosed()) return;
                    importState.fileFormat = pipeline.format;
                    importState.formatLabel = pipeline.formatLabel;
                    importState.importMode = pipeline.importMode;
                    importState.pipelineMeta = pipeline.pipelineMeta;
                    importState.totalChunks = pipeline.totalBatches;
                    importState.chunkByteSize = pipeline.batchSize || oldBatchSize;

                    if (pipeline.cursors && startBatch > 0) {
                        const rowsFromCursors = pipeline.cursors.reduce((s, c) => s + (c.rowsDone || 0), 0);
                        const rowsAlreadyDone = rowsFromCursors > 0
                            ? rowsFromCursors
                            : startBatch * oldBatchSize;
                        if (rowsFromCursors === 0 && rowsAlreadyDone > 0) {
                            setImportStatusMessage(`Seeking to row ${rowsAlreadyDone.toLocaleString()}… (one-time resume step)`, { active: true });
                            updateImportUi();
                            await yieldToMainThread();
                            seekSqliteCursorsToRow(pipeline.db, pipeline.cursors, rowsAlreadyDone);
                        }
                        importState.pipelineMeta.cursors = pipeline.cursors;
                        startBatch = Math.floor(
                            pipeline.cursors.reduce((s, c) => s + c.rowsDone, 0) / pipeline.batchSize
                        );
                    }
                    saveImportJob();
                }

                if (statusEl) {
                    const tables = importState.pipelineMeta?.tables;
                    const tableInfo = tables?.length ? ` · ${tables.length} table(s): ${tables.slice(0, 3).map(t => t.name).join(', ')}${tables.length > 3 ? '…' : ''}` : '';
                    const batchSize = pipeline.batchSize || importState.chunkByteSize;
                    const turbo = importState.pipelineMeta?.directMap ? ` · turbo ${batchSize} rows/batch` : '';
                    const rowsTotal = pipeline.rowsTotal || importState.pipelineMeta?.rowsTotal;
                    const label = importState.schemaMapping ? (importState.formatLabel || 'Schema-mapped database') : detected.label;
                    const pipelineMsg = rowsTotal
                        ? `${label}${tableInfo} · ~${Number(rowsTotal).toLocaleString()} rows${turbo} · ${cfg.provider}/${cfg.model}`
                        : `${label}${tableInfo} · ${importState.totalChunks} batches · ${cfg.provider}/${cfg.model}`;
                    setImportStatusMessage(pipelineMsg, { active: true });
                }
                updateImportUi();

                const totalRows = pipeline.rowsTotal || importState.pipelineMeta?.rowsTotal || 0;
                if (totalRows > 250000) importState.identityMergeOnly = true;
                if (pipeline.batchSize && importState.pipelineMeta?.directMap) {
                    const ideal = getStructuredBatchSize(totalRows, true);
                    if (pipeline.batchSize < ideal) {
                        pipeline.batchSize = ideal;
                        importState.pipelineMeta.batchSize = ideal;
                        importState.chunkByteSize = ideal;
                        saveImportJob();
                    }
                }

                await ensureProfileStoreForImport(file, pipeline);
                if (abortImportLoopIfClosed()) return;

                const archiveTotal = getArchiveCount();
                let matchIndex;
                try {
                    matchIndex = await buildMatchIndexForImport((done, total) => {
                        if (isImportWorkflowDismissed()) return;
                        setImportStatusMessage(`Preparing match index ${done.toLocaleString()}/${total.toLocaleString()} profiles…`, { active: true });
                        updateImportUi();
                    });
                } catch (indexErr) {
                    console.warn('Match index build failed — continuing with empty index', indexErr);
                    matchIndex = createEmptyMatchIndex();
                }
                if (abortImportLoopIfClosed()) return;
                lastImportArchiveUiCount = archiveTotal;
                let lastSaveAt = startBatch;
                let lastJobSaveAt = startBatch;
                let recordsSinceMacroRestart = 0;
                const totalBatches = importState.totalChunks;
                const useKeyset = !!pipeline.cursors;
                const useStreaming = !!pipeline.streaming || (pipeline.textHeuristic && !!pipeline.streaming);
                const isTurbo = !!importState.pipelineMeta?.directMap || !!importState.pipelineMeta?.forceDirectMap || !!pipeline.textHeuristic;
                const yieldEvery = isTurbo ? IMPORT_YIELD_EVERY_CHUNKS_TURBO : IMPORT_YIELD_EVERY_CHUNKS;
                let rowsProcessed = useKeyset
                    ? pipeline.cursors.reduce((s, c) => s + (c.rowsDone || 0), 0)
                    : (pipeline.pipelineMeta?.schemaStreamState?.rowsDone
                        || importState.pipelineMeta?.schemaStreamState?.rowsDone
                        || resumeRowsDone
                        || startBatch * (pipeline.batchSize || IMPORT_ROW_BATCH_SIZE));
                let b = pipeline.pipelineMeta?.schemaStreamState?.batchNum ?? startBatch;
                const importStartedAt = Date.now();

                if (!isFreshImport) {
                    setImportStatusMessage(`Resuming import… reading from row ${Number(rowsProcessed).toLocaleString()}…`, { active: true });
                    updateImportUi();
                    await yieldToMainThread();
                } else {
                    setImportStatusMessage('Reading first batch of records…', { active: true });
                    updateImportUi();
                    await yieldToMainThread();
                }

                for (let loop = 0; ; loop++) {
                    if (importState.stopped || isImportWorkflowDismissed()) break;
                    if (useKeyset) {
                        if (pipeline.cursors.every(c => c.done)) break;
                        if (loop > totalBatches + 5) break;
                    } else if (!useStreaming && b >= totalBatches) {
                        break;
                    }

                    await waitWhilePaused();
                    if (importState.stopped || isImportWorkflowDismissed()) break;
                    if (yieldImportRunnerIfLost()) break;
                    if (loop % yieldEvery === 0) await yieldToMainThread();

                    const batch = useKeyset
                        ? pipeline.getBatch()
                        : useStreaming
                            ? await pipeline.getBatch()
                            : await pipeline.getBatch(b);
                    if (!batch) {
                        if (useKeyset || useStreaming) break;
                        b++;
                        importState.currentChunk = b;
                        continue;
                    }

                    if (loop % IMPORT_UI_EVERY_CHUNKS === 0) {
                        let loopMsg = '';
                        if (batch.format === 'text') {
                            const mode = pipeline.textHeuristic || (importState.totalChunks || 0) > 100 ? 'fast column parse' : 'AI extract';
                            loopMsg = `${importState.formatLabel || 'Text'} · batch ${b + 1}/${totalBatches} · ${formatBytes(batch.byteStart)}–${formatBytes(batch.byteEnd)} · ${mode}`;
                        } else if (batch.format === 'schema' && useStreaming) {
                            const bytePos = pipeline.pipelineMeta?.schemaStreamState?.fileBytePos || importState.bytesProcessed;
                            const pct = file.size ? Math.min(100, Math.round((bytePos / file.size) * 100)) : 0;
                            loopMsg = `${batch.formatLabel} · ${rowsProcessed.toLocaleString()} rows imported · ${formatBytes(bytePos)}/${formatBytes(file.size)} (${pct}%)`;
                        } else if (useStreaming) {
                            const bytePos = pipeline.pipelineMeta?.streamState?.bytePos || importState.bytesProcessed;
                            const pct = file.size ? Math.min(100, Math.round((bytePos / file.size) * 100)) : 0;
                            const elapsed = (Date.now() - importStartedAt) / 1000;
                            const rps = elapsed > 0 && rowsProcessed > 0 ? Math.round(rowsProcessed / elapsed) : 0;
                            loopMsg = `${batch.formatLabel} · ${batch.rows.length} rows · ${formatBytes(bytePos)}/${formatBytes(file.size)} (${pct}%)${rps > 0 ? ` · ~${rps.toLocaleString()} rows/s` : ''}`;
                        } else if (useKeyset && totalRows) {
                            const pct = Math.min(100, Math.round((rowsProcessed / totalRows) * 100));
                            const elapsed = (Date.now() - importStartedAt) / 1000;
                            const rps = elapsed > 0 ? Math.round((rowsProcessed - (startBatch * pipeline.batchSize)) / elapsed) : 0;
                            loopMsg = `${batch.formatLabel} · "${batch.table}" · ${rowsProcessed.toLocaleString()}/${totalRows.toLocaleString()} rows (${pct}%)${rps > 0 ? ` · ~${rps.toLocaleString()} rows/s` : ''}`;
                        } else {
                            loopMsg = `Batch ${b + 1}/${totalBatches} · ${batch.formatLabel} · ${batch.rows.length} rows`;
                        }
                        setImportStatusMessage(loopMsg, { active: true });
                    }

                    try {
                    if (batch.format === 'text') {
                        await processTextBatch(batch, file, matchIndex, importState.abortController.signal);
                        recordsSinceChunkCommit += batch.rows?.length || 0;
                        importState.bytesProcessed = batch.byteEnd || pipeline.pipelineMeta?.textStreamState?.fileBytePos || importState.bytesProcessed;
                        if (pipeline.pipelineMeta?.textStreamState) {
                            importState.pipelineMeta.textStreamState = pipeline.pipelineMeta.textStreamState;
                        }
                    } else if (batch.format === 'schema' || importState.schemaMapping) {
                        await processSchemaMappedBatch(batch, file, matchIndex, importState.schemaConfig);
                        rowsProcessed += batch.rows?.length || 0;
                        recordsSinceChunkCommit += batch.rows?.length || 0;
                        if (pipeline.pipelineMeta?.schemaStreamState) {
                            importState.pipelineMeta.schemaStreamState = pipeline.pipelineMeta.schemaStreamState;
                            importState.pipelineMeta.rowOffset = pipeline.pipelineMeta.schemaStreamState.rowsDone || rowsProcessed;
                            b = pipeline.pipelineMeta?.schemaStreamState?.batchNum ?? b;
                        }
                        importState.bytesProcessed = pipeline.pipelineMeta?.schemaStreamState?.fileBytePos
                            || (totalRows ? Math.round((rowsProcessed / totalRows) * file.size) : Math.round(((b + 1) / totalBatches) * file.size));
                    } else {
                        await processStructuredBatch(batch, file, matchIndex, importState.abortController.signal);
                        rowsProcessed += batch.rows.length;
                        recordsSinceChunkCommit += batch.rows.length;
                        if (useKeyset) {
                            importState.pipelineMeta.cursors = pipeline.cursors;
                            importState.bytesProcessed = totalRows
                                ? Math.round((rowsProcessed / totalRows) * file.size)
                                : importState.bytesProcessed;
                        } else if (useStreaming) {
                            importState.pipelineMeta.streamState = pipeline.pipelineMeta?.streamState;
                            importState.bytesProcessed = pipeline.pipelineMeta?.streamState?.bytePos || importState.bytesProcessed;
                        } else {
                            importState.bytesProcessed = Math.round(((b + 1) / totalBatches) * file.size);
                        }
                    }
                    } catch (batchErr) {
                        if (batchErr?.name === 'AbortError') throw batchErr;
                        console.error('Import batch failed', batchErr);
                        importState.phase = importState.storedInIdb ? 'paused' : 'awaiting_file';
                        importState.paused = true;
                        saveImportJob();
                        if (statusEl) {
                            setImportStatusMessage(
                                `Error at batch ${b + 1}: ${batchErr?.message || batchErr}. Progress saved — press Resume to continue.`,
                                { animate: false, active: false }
                            );
                        }
                        break;
                    }

                    b++;
                    importState.currentChunk = b;
                    await flushProfileStorePending();
                    if (matchIndex && matchIndex.chunked) {
                        matchIndex.byEmail = {}; matchIndex.byPhone = {}; matchIndex.byName = {}; matchIndex.byFbId = {}; matchIndex.byId = {};
                    }
                    recordsSinceMacroRestart += batch.rows?.length || (batch.rawText ? 500 : 0);
                    await commitImportChunkIfNeeded();

                    if (b - lastSaveAt >= IMPORT_SAVE_EVERY_CHUNKS) {
                        if (!shouldSkipPeriodicImportSave()) {
                            scheduleSaveData({ idbOnly: true });
                        }
                        lastSaveAt = b;
                    }
                    if (b - lastJobSaveAt >= IMPORT_JOB_SAVE_EVERY) {
                        if (!shouldSkipPeriodicImportSave()) saveImportJob();
                        lastJobSaveAt = b;
                    }
                    if (loop % IMPORT_UI_EVERY_CHUNKS === 0) updateImportUi();

                    if (recordsSinceMacroRestart >= 200000) {
                        importState.macroRestarting = true;
                        break;
                    }
                }

                if (!isImportWorkflowDismissed()) {
                    await yieldToMainThread();
                    bumpFilteredList();
                    if (importState.stopped) {
                        importState.phase = 'stopped';
                        saveImportJob();
                        if (statusEl) {
                            setImportStatusMessage(
                                `Stopped — created ${importState.recordsCreated}, merged ${importState.recordsMerged} (${importState.recordsFound} entries).`,
                                { animate: false, active: false }
                            );
                        }
                    } else if (importState.macroRestarting) {
                        setImportStatusMessage(`Clearing memory cache (${importState.recordsFound} imported)...`, { active: true });
                        saveImportJob();
                        await flushProfileStorePending(true);
                        if (pipeline && pipeline.close) pipeline.close();
                        setTimeout(() => {
                            importState.macroRestarting = false;
                            if (window.resumeImportWithFile) window.resumeImportWithFile(file);
                        }, 500);
                        return;
                    } else if (importState.paused || importState.phase === 'paused' || importState.phase === 'awaiting_file' || importState.phase === 'error') {
                        saveImportJob();
                    } else {
                        await completeImportSuccess(statusEl);
                    }
                    await flushProfileStorePending(true);
                    const savePromise = flushSaveData({ idbOnly: true });
                    const archiveTotal = getArchiveCount();
                    if (archiveTotal >= 15000) {
                        savePromise.catch(e => console.warn('Background archive save failed', e));
                    } else {
                        if (archiveTotal >= 2500 && statusEl && !IS_BACKGROUND_IMPORT && importState.phase !== 'done') {
                            setImportStatusMessage(
                                profileStoreMode
                                    ? `Saving ${archiveTotal.toLocaleString()} profiles to local database…`
                                    : `Saving ${archiveTotal.toLocaleString()} profiles to archive…`,
                                { animate: false, active: true }
                            );
                        }
                        await savePromise;
                    }
                    if (importState.phase === 'stopped' && docsView === 'grid') {
                        scheduleRenderGrid({ force: true });
                    }
                }
            } catch (err) {
                if (isImportWorkflowDismissed()) {
                    await flushSaveData({ idbOnly: true }).catch(() => {});
                } else if (err.name === 'AbortError') {
                    if (!isImportWorkflowDismissed()) {
                        importState.phase = 'stopped';
                        if (statusEl) setImportStatusMessage(`Stopped — created ${importState.recordsCreated}, merged ${importState.recordsMerged}.`, { animate: false, active: false });
                        await flushSaveData({ idbOnly: true });
                        bumpFilteredList();
                        saveImportJob();
                        if (docsView === 'grid') scheduleRenderGrid({ force: true });
                    }
                } else {
                    importState.phase = importState.storedInIdb ? 'paused' : 'awaiting_file';
                    importState.paused = true;
                    console.error(err);
                    const msg = err.message || 'Import failed';
                    if (statusEl) {
                        setImportStatusMessage(
                            (msg.startsWith('Cannot reach Ollama') || msg.includes('Ollama'))
                                ? msg + ' Progress saved — resume when ready.'
                                : msg.includes('quota') || msg.includes('QuotaExceeded')
                                    ? `Storage full at batch ${importState.currentChunk + 1} — saved to IndexedDB. Resume to continue.`
                                    : `Error at batch ${importState.currentChunk + 1}: ${msg}. Progress saved.`,
                            { animate: false, active: false }
                        );
                    }
                    await flushSaveData({ idbOnly: true }).catch(() => {});
                    bumpFilteredList();
                    saveImportJob();
                }
            } finally {
                pipeline?.close?.();
                importState.running = false;
                importState.abortController = null;
                if (isImportWorkflowDismissed()) return;
                if (importState.phase !== 'analyzing') {
                    stopRunnerLockHeartbeat();
                }
                if (importState.phase === 'done') {
                    importState.bytesProcessed = importState.fileSize;
                }
                updateImportUi();
                if (importState.phase === 'done' && !IS_BACKGROUND_IMPORT && importState.statusMessage) {
                    showImportTaskCompletionNotice(importState.statusMessage);
                }
            }
        };

        const runDatabaseImport = async (file, resumeJob = null, options = {}) => {
            if (importState.running) {
                alert('An import is already running.');
                return;
            }
            importState.sessionFile = file;
            await ensureProfileStoreForImport(file);
            const cfg = getDocsAiConfig();
            if (!resumeJob && !options.schemaMapping && cfg.provider !== 'local' && !cfg.apiKey) {
                alert('Configure an API key in AI settings before importing.');
                return;
            }

            let startBatch = 0;
            let detected = null;
            if (resumeJob) {
                if (!filesMatchJob(file, resumeJob)) {
                    alert(`File mismatch. Select the same file: ${resumeJob.fileName} (${formatBytes(resumeJob.fileSize)})`);
                    return;
                }
                applyImportJobToState(resumeJob);
                startBatch = resumeJob.currentChunk || 0;
                detected = { format: resumeJob.fileFormat, label: resumeJob.formatLabel, importMode: resumeJob.importMode };
            } else {
                if (options.schemaMapping) {
                    importState.schemaMapping = options.schemaMapping;
                    importState.schemaConfig = options.schemaConfig || createEmptySchemaConfig(options.schemaMapping);
                    importState.importDetected = options.detected || null;
                    detected = { format: 'schema', label: 'Schema-mapped database', importMode: 'schema' };
                } else {
                    detected = await detectDatabaseFormat(file);
                }
                const skipAi = !!importState.schemaMapping || (detected.importMode === 'structured' && detected.forceDirectMap);
                if (cfg.provider === 'local' && !skipAi) {
                    const statusEl = document.getElementById('importStatus');
                    setImportBarVisible(true);
                    document.getElementById('importBar')?.classList.remove('minimized', 'done', 'stopped', 'error', 'awaiting_file');
                    if (statusEl) setImportStatusMessage('Checking Ollama at localhost:11434…', { active: true });
                    importState.fileName = file.name;
                    updateImportUi();
                    const ollamaUp = await checkOllamaAvailable();
                    if (!ollamaUp) {
                        importState.phase = 'error';
                        if (statusEl) setImportStatusMessage('Ollama is not running. Start Ollama on localhost:11434 or switch to an API model in AI settings.', { animate: false, active: false });
                        updateImportUi();
                        return;
                    }
                }

                importState.jobId = 'import_' + Date.now();
                importState.paused = false;
                importState.stopped = false;
                importState.fileName = file.name;
                importState.fileSize = file.size;
                importState.fileLastModified = file.lastModified;
                importState.fileFormat = detected.format;
                importState.formatLabel = importState.schemaMapping ? 'Schema-mapped database' : detected.label;
                importState.importMode = importState.schemaMapping ? 'schema' : detected.importMode;
                importState.importDetected = detected;
                importState.pipelineMeta = detected?.delim ? {
                    textDelim: detected.delim,
                    textColumns: detected.columns || null,
                    forceDirectMap: !!detected.forceDirectMap,
                    headerSkipped: false
                } : null;
                if (importState.schemaConfig) {
                    savePersistedSchemaConfig(file, importState.schemaConfig);
                }
                setImportStatusMessage(`Caching ${file.name} for resume…`, { active: true });
                updateImportUi();
                await ensureImportFileCached(file, importState.jobId);

                setImportBarVisible(true);
                document.getElementById('importBar')?.classList.remove('minimized', 'done', 'stopped', 'error', 'awaiting_file', 'analyzing', 'analysis-done');
                const statusEl = document.getElementById('importStatus');
                if (statusEl) {
                    statusEl.classList.remove('hidden');
                    const turboNote = importState.schemaMapping ? ' · configured field mapping'
                        : detected.forceDirectMap ? ' · direct column mapping (no AI)' : '';
                    setImportStatusMessage(`Detected ${importState.formatLabel}${turboNote} · preparing import…`, { active: true });
                }
                saveImportJob();
                updateImportUi();
            }

            await executeImportLoop(file, startBatch, detected);
        };

        const tryResumeImportJob = async (openFilePicker = false) => {
            repairImportRunnerOnLoad();
            const job = loadImportJob();
            if (!job || job.stopped) {
                if (openFilePicker) alert('No saved import to resume.');
                return false;
            }
            if (job.phase === 'done') {
                await clearImportJob();
                return false;
            }

            applyImportJobToState(job);
            normalizeInterruptedImportJob();
            setImportBarVisible(true);
            document.getElementById('importBar')?.classList.remove('minimized', 'done', 'stopped', 'error', 'awaiting_file');

            importState.pipelineMeta = repairImportPipelineMeta(importState.sessionFile, importState.pipelineMeta);

            if (importState.sessionFile && filesMatchJob(importState.sessionFile, job)) {
                return await resumeImportWithFile(importState.sessionFile, job);
            }

            if (job.storedInIdb) {
                try {
                    const stored = await idbGetFile(job.id);
                    const file = fileFromIdbEntry(stored, job);
                    if (file) {
                        return await resumeImportWithFile(file, job);
                    }
                } catch (e) {
                    console.warn('Could not load cached import file', e);
                }
            }

            importState.phase = 'awaiting_file';
            importState.paused = true;
            saveImportJob();
            promptReattachFile(job);
            updateImportUi();

            if (openFilePicker) {
                setImportStatusMessage('Choose the same database file to continue…', { animate: false, active: false });
                document.getElementById('importFileInput')?.click();
            }
            return false;
        };

        const restoreImportJobUi = (options = {}) => {
            repairImportRunnerOnLoad();
            const job = loadImportJob();
            if (!job || job.stopped || job.phase === 'done') return;
            applyImportJobToState(job);
            normalizeInterruptedImportJob();
            if (IS_BACKGROUND_IMPORT) return restoreImportJobUiBackground(job, options);
            const autoResume = (options.autoResume ?? true) && !isBackgroundRunnerActive();
            setImportBarVisible(true);
            document.getElementById('importBar')?.classList.remove('minimized', 'done', 'stopped');
            setImportStatusMessage(getImportResumeStatusMessage(job), { animate: false, active: false });
            updateImportUi();
            if (isBackgroundRunnerActive()) {
                startImportUiPollFromBackground();
                return;
            }
            scheduleImportAutoResume(job, { ...options, autoResume });
        };

        const restoreImportJobUiBackground = (job, options = {}) => {
            scheduleImportAutoResume(job, options);
        };

        const scheduleImportAutoResume = (job, options = {}) => {
            const autoResume = options.autoResume ?? IS_BACKGROUND_IMPORT;
            if (!autoResume || importState.running) return;
            const canAuto = importState.storedInIdb && (
                importState.phase === 'paused'
                || importState.phase === 'extracting'
                || importState.phase === 'awaiting_file'
                || importState.phase === 'error'
            );
            if (!canAuto) {
                if (importState.phase === 'awaiting_file' && importState.sessionFile && filesMatchJob(importState.sessionFile, job) && !IS_BACKGROUND_IMPORT) {
                    setTimeout(() => { resumeImportWithFile(importState.sessionFile, job); }, 120);
                    return;
                }
                if ((importState.phase === 'awaiting_file' || importState.phase === 'paused') && !IS_BACKGROUND_IMPORT) {
                    promptReattachFile(job);
                }
                return;
            }
            setTimeout(() => { tryResumeImportJob(false); }, IS_BACKGROUND_IMPORT ? 50 : 120);
        };

        const restoreAnalysisJobUi = async (options = {}) => {
            const job = loadAnalysisJob();
            if (!job) return false;
            if (!['analyzing', 'awaiting_config', 'awaiting_pattern_config', 'awaiting_analysis_file', 'error'].includes(job.phase)) {
                await clearAnalysisJob();
                return false;
            }

            importState.analysisJobId = job.id;
            importState.fileName = job.fileName;
            importState.fileSize = job.fileSize;
            importState.fileLastModified = job.fileLastModified || 0;
            importState.phase = job.phase;
            importState.analysisProgress = job.analysisProgress ?? 0;
            importState.analysisLabel = job.analysisLabel || '';
            importState.analysisStoredInIdb = !!job.storedInIdb;
            importState.analysisFileReuseImportId = job.reuseImportFileId || null;
            importState.analysisResumeStage = job.resumeStage || 'start';
            importState.linkedAnalysisImportJobId = job.linkedImportJobId || null;
            lastAnalysisStatusLabel = importState.analysisLabel;

            importConfigState = {
                file: null,
                detected: job.config?.detected || null,
                schema: job.config?.schema || null,
                samples: job.config?.samples || [],
                sampleIndex: job.config?.sampleIndex || 0,
                mode: job.config?.mode || 'initial',
                patternSignature: job.config?.patternSignature || null,
                schemaConfig: job.config?.schemaConfig || null,
                uncoveredKeys: job.config?.uncoveredKeys || []
            };

            if (!IS_BACKGROUND_IMPORT) {
                setImportBarVisible(true);
                document.getElementById('importBar')?.classList.remove('minimized', 'done', 'stopped');
                if (job.phase === 'awaiting_config' || job.phase === 'awaiting_pattern_config') {
                    document.getElementById('importBar')?.classList.add(job.phase === 'awaiting_pattern_config' ? 'pattern-needed' : 'analysis-done');
                } else if (job.phase === 'analyzing') {
                    document.getElementById('importBar')?.classList.add('analyzing');
                } else if (job.phase === 'error') {
                    document.getElementById('importBar')?.classList.add('error');
                } else if (job.phase === 'awaiting_analysis_file') {
                    document.getElementById('importBar')?.classList.add('awaiting_file');
                }
                updateImportUi();
            }

            const file = await resolveAnalysisFile(job);
            if (file) {
                importConfigState.file = file;
                importState.sessionFile = file;
            }

            if (job.phase === 'awaiting_config' || job.phase === 'awaiting_pattern_config') {
                if (job.config?.schema) {
                    if (!IS_BACKGROUND_IMPORT) updateImportUi();
                    return true;
                }
            }

            if (job.phase === 'error') {
                return true;
            }

            if (job.phase === 'awaiting_analysis_file' || (job.phase === 'analyzing' && !file)) {
                if (!IS_BACKGROUND_IMPORT) {
                    importState.phase = 'awaiting_analysis_file';
                    importState.analysisLabel = importState.analysisLabel || 'Re-attach file to continue analysis';
                    await saveAnalysisJob();
                    updateImportUi();
                }
                return true;
            }

            if (job.phase === 'analyzing' && file) {
                importState.analysisAbortController = new AbortController();
                importState.phase = 'analyzing';
                await runImportAnalysisPipeline(file, { isPattern: job.config?.mode === 'mid_import', resume: true });
                return true;
            }

            return true;
        };

        const restoreImportWorkflowUi = async (options = {}) => {
            const autoResume = options.autoResume ?? (IS_BACKGROUND_IMPORT || !isBackgroundRunnerActive());
            const analysisJob = loadAnalysisJob();
            if (analysisJob && ['analyzing', 'awaiting_config', 'awaiting_pattern_config', 'awaiting_analysis_file', 'error'].includes(analysisJob.phase)) {
                await restoreAnalysisJobUi({ autoResume });
                return;
            }
            restoreImportJobUi({ autoResume });
        };

        // ── Import schema configuration wizard ─────────────────────────────
        const SCHEMA_FIELD_ROLES = [
            { id: 'name', label: 'Name' },
            { id: 'firstName', label: 'First name' },
            { id: 'lastName', label: 'Last name' },
            { id: 'nationalId', label: 'National ID' },
            { id: 'phone', label: 'Phone' },
            { id: 'street', label: 'Street (רח)' },
            { id: 'city', label: 'City' },
            { id: 'tribe', label: 'Tribe (שבט)' },
            { id: 'parentName', label: 'Parent / guardian' },
            { id: 'neighborhood', label: 'Neighborhood' },
            { id: 'houseNumber', label: 'House number' },
            { id: 'email', label: 'Email' },
            { id: 'gender', label: 'Gender' },
            { id: 'age', label: 'Age' },
            { id: 'dob', label: 'Date of birth' },
            { id: 'website', label: 'Website / social link' },
            { id: 'custom', label: 'Custom field' },
            { id: 'ignore', label: 'Ignore' }
        ];

        const SCHEMA_SINGLETON_ROLES = new Set([
            'name', 'firstName', 'lastName', 'nationalId', 'dob', 'gender', 'age',
            'tribe', 'parentName', 'neighborhood', 'houseNumber', 'website', 'street', 'city'
        ]);

        const SCHEMA_MULTI_ROLES = new Set(['phone', 'email', 'custom', 'ignore']);

        const schemaMatchSpecificity = (match) => {
            const m = String(match || 'all');
            if (m === 'all') return 0;
            if (m.startsWith('column:')) return 1;
            return 10 + m.length;
        };

        const schemaFieldRuleSignature = (field) => [
            field?.source || '',
            field?.match || '',
            field?.role || '',
            field?.column || '',
            field?.extract || '',
            field?.separator || '',
            field?.segmentIndex ?? '',
            field?.pattern || ''
        ].join('\0');

        const getSchemaRoleLabel = (roleId) =>
            SCHEMA_FIELD_ROLES.find(r => r.id === roleId)?.label || roleId || 'Custom field';

        const collectSchemaMappingConflicts = (schema) => {
            const conflicts = [];
            if (!schema?.fields?.length) return conflicts;

            const roleFields = new Map();
            const columnFields = new Map();
            const idCounts = new Map();
            const ruleSigs = new Map();

            for (const field of schema.fields) {
                if (field.id) idCounts.set(field.id, (idCounts.get(field.id) || 0) + 1);

                const sig = schemaFieldRuleSignature(field);
                if (ruleSigs.has(sig)) {
                    conflicts.push({
                        type: 'duplicate_rule',
                        fieldIds: [ruleSigs.get(sig), field.id],
                        message: `Duplicate rule for "${field.label || field.id}"`
                    });
                } else {
                    ruleSigs.set(sig, field.id);
                }

                const role = field.role || 'custom';
                if (!SCHEMA_MULTI_ROLES.has(role)) {
                    if (!roleFields.has(role)) roleFields.set(role, []);
                    roleFields.get(role).push(field.id);
                }

                if (field.source === 'column' && field.column) {
                    const colKey = String(field.column).toLowerCase();
                    if (columnFields.has(colKey)) {
                        conflicts.push({
                            type: 'duplicate_column',
                            column: field.column,
                            fieldIds: [columnFields.get(colKey), field.id],
                            message: `Column "${field.column}" mapped more than once`
                        });
                    } else {
                        columnFields.set(colKey, field.id);
                    }
                }
            }

            for (const [role, fieldIds] of roleFields.entries()) {
                if (fieldIds.length > 1) {
                    conflicts.push({
                        type: 'duplicate_role',
                        role,
                        fieldIds,
                        message: `Multiple fields map to "${getSchemaRoleLabel(role)}"`
                    });
                }
            }

            for (const [id, count] of idCounts.entries()) {
                if (count > 1) {
                    conflicts.push({
                        type: 'duplicate_id',
                        fieldId: id,
                        count,
                        message: `Field id "${id}" appears ${count} times`
                    });
                }
            }

            return conflicts;
        };

        const getDuplicateFieldIdsFromConflicts = (conflicts) => {
            const ids = new Set();
            for (const c of conflicts) {
                (c.fieldIds || []).forEach(id => ids.add(id));
                if (c.fieldId) ids.add(c.fieldId);
            }
            return ids;
        };

        const normalizeImportSchemaFields = (schema, { demoteExtras = true } = {}) => {
            if (!schema?.fields?.length) return { schema, fixed: 0 };

            let fixed = 0;
            const fields = schema.fields.map(f => ({ ...f }));

            const seenIds = new Set();
            fields.forEach((field, index) => {
                let id = String(field.id || `field_${index + 1}`).trim() || `field_${index + 1}`;
                if (seenIds.has(id)) {
                    const base = id;
                    let n = 2;
                    while (seenIds.has(`${base}_${n}`)) n++;
                    id = `${base}_${n}`;
                    field.id = id;
                    fixed++;
                } else {
                    field.id = id;
                }
                seenIds.add(id);
            });

            const seenRuleSigs = new Set();
            const dedupedFields = [];
            for (const field of fields) {
                const sig = schemaFieldRuleSignature(field);
                if (seenRuleSigs.has(sig)) {
                    fixed++;
                    continue;
                }
                seenRuleSigs.add(sig);
                dedupedFields.push(field);
            }
            schema.fields = dedupedFields;

            if (demoteExtras) {
                const roleBest = new Map();
                for (const field of schema.fields) {
                    const role = field.role || 'custom';
                    if (SCHEMA_MULTI_ROLES.has(role)) continue;

                    const score = schemaMatchSpecificity(field.match)
                        + (field.source === 'line' ? 3 : 0)
                        + (field.source === 'column' ? 2 : 0);
                    const prev = roleBest.get(role);
                    if (!prev) {
                        roleBest.set(role, { field, score });
                        continue;
                    }
                    if (score > prev.score) {
                        if (prev.field.role === role) {
                            prev.field.role = 'ignore';
                            fixed++;
                        }
                        roleBest.set(role, { field, score });
                    } else if (field.role === role) {
                        field.role = 'ignore';
                        fixed++;
                    }
                }

                const seenColumns = new Set();
                for (const field of schema.fields) {
                    if (field.source !== 'column' || !field.column) continue;
                    const colKey = String(field.column).toLowerCase();
                    if (seenColumns.has(colKey)) {
                        field.role = 'ignore';
                        fixed++;
                    } else {
                        seenColumns.add(colKey);
                    }
                }
            }

            return { schema, fixed };
        };

        const applyImportConfigDuplicateFix = ({ rerender = true } = {}) => {
            if (!importConfigState.schema) return 0;
            const { schema, fixed } = normalizeImportSchemaFields(importConfigState.schema, { demoteExtras: true });
            importConfigState.schema = schema;
            if (rerender) renderImportConfigUi();
            return fixed;
        };

        window.importConfigFixDuplicates = () => {
            const fixed = applyImportConfigDuplicateFix({ rerender: true });
            if (!fixed) refreshImportConfigDuplicateUi();
        };

        const syncImportConfigRolePickersFromSchema = () => {
            document.querySelectorAll('.import-config-role-picker[data-schema-field-id]').forEach(picker => {
                const id = picker.getAttribute('data-schema-field-id');
                const field = importConfigState.schema?.fields?.find(f => f.id === id);
                if (!field) return;
                const role = field.role || 'custom';
                picker.setAttribute('data-role', role);
                const span = picker.querySelector('.import-config-role-btn span');
                if (span) span.textContent = getSchemaRoleLabel(role);
            });
            updateImportConfigIgnoredRowStyles();
        };

        const clearDuplicateSchemaRoleFromOthers = (role, keepFieldId) => {
            if (!role || SCHEMA_MULTI_ROLES.has(role) || !importConfigState.schema?.fields) return;
            importConfigState.schema.fields.forEach(field => {
                if (field.id !== keepFieldId && field.role === role) {
                    field.role = 'ignore';
                }
            });
            document.querySelectorAll('.import-config-role-picker[data-schema-field-id]').forEach(picker => {
                const id = picker.getAttribute('data-schema-field-id');
                if (id !== keepFieldId && picker.getAttribute('data-role') === role) {
                    picker.setAttribute('data-role', 'ignore');
                    const span = picker.querySelector('.import-config-role-btn span');
                    if (span) span.textContent = getSchemaRoleLabel('ignore');
                }
            });
            updateImportConfigIgnoredRowStyles();
        };

        const refreshImportConfigDuplicateUi = () => {
            const notice = document.getElementById('importConfigDuplicateNotice');
            const schema = importConfigState.schema;
            if (!schema || !notice) return;

            const conflicts = collectSchemaMappingConflicts(schema);
            const dupFieldIds = getDuplicateFieldIdsFromConflicts(conflicts);

            document.querySelectorAll('.import-config-fields tbody tr[data-field-id]').forEach(row => {
                const id = row.getAttribute('data-field-id');
                row.classList.toggle('is-duplicate-row', dupFieldIds.has(id));
            });
            updateImportConfigIgnoredRowStyles();
            document.querySelectorAll('.import-config-role-picker[data-schema-field-id]').forEach(picker => {
                const id = picker.getAttribute('data-schema-field-id');
                picker.classList.toggle('is-duplicate', dupFieldIds.has(id));
            });

            if (!conflicts.length) {
                notice.classList.add('hidden');
                notice.classList.remove('is-error', 'is-resolved');
                notice.innerHTML = '';
                return;
            }

            const roleConflicts = conflicts.filter(c => c.type === 'duplicate_role');
            const columnConflicts = conflicts.filter(c => c.type === 'duplicate_column');
            const ruleConflicts = conflicts.filter(c => c.type === 'duplicate_rule' || c.type === 'duplicate_id');
            const parts = [];
            if (roleConflicts.length) parts.push(`${roleConflicts.length} duplicate role${roleConflicts.length > 1 ? 's' : ''}`);
            if (columnConflicts.length) parts.push(`${columnConflicts.length} duplicate column${columnConflicts.length > 1 ? 's' : ''}`);
            if (ruleConflicts.length) parts.push(`${ruleConflicts.length} duplicate rule${ruleConflicts.length > 1 ? 's' : ''}`);

            notice.classList.remove('hidden', 'is-resolved');
            notice.classList.add('is-error');
            notice.innerHTML = `
                <strong>Duplicate mapping detected</strong> — ${escapeHtml(parts.join(', '))}.
                Only one field should map to roles like Name, National ID, or City.
                Reassign duplicates or click Fix duplicates to keep the most specific rule and set extras to Ignore.
                <button type="button" class="import-config-dedupe-btn" onclick="importConfigFixDuplicates()">Fix duplicates</button>
            `;
        };

        const SCHEMA_ANALYSIS_PROMPT = `You analyze database samples and return a field mapping schema for importing person profiles.

Return ONLY valid JSON:
{
  "recordStructure": "json_kv_object" | "json_array" | "delimited_row",
  "recordDescription": "brief explanation",
  "fields": [
    {
      "id": "f1",
      "label": "Human-readable field label",
      "source": "kv_key" | "kv_value" | "column" | "line",
      "column": "column name if delimited",
      "match": "all" | "key_prefix:שבט" | "value_prefix:רח" | "key_contains:TEXT" | "value_contains:TEXT",
      "role": "name|firstName|lastName|nationalId|phone|street|city|tribe|parentName|neighborhood|houseNumber|email|gender|age|dob|website|custom|ignore",
      "extract": "whole" | "segment" | "regex" | "before_separator",
      "separator": " - ",
      "segmentIndex": 0,
      "pattern": "regex pattern",
      "example": "example from sample"
    }
  ]
}

Rules:
- Hebrew: שבט = tribe, רח or רחוב = street, 9-digit numbers in keys often = national ID, numbers starting with 0 = phone, מין = gender, גיל = age.
- Delimited lines like "972599995003 - https://www.facebook.com/100017999611291 - Hamalawi Hasan" MUST be split with source "line", extract "segment", separator " - ": segment 0 = phone, regex for profile/social URL = website role, last segment = name. NEVER map the whole line to name.
- Any http(s) URL or social profile link (Facebook, Instagram, LinkedIn, X, etc.) maps to role "website" — not a custom field.
- For json_kv_object: one JSON object = one person; keys/values hold embedded data (e.g. "Name - ID -" in key, "parent - city - phone" in value).
- Use segment extract with separator " - " when multiple parts appear in one string.
- Use regex for IDs (\\\\b\\\\d{8,9}\\\\b) and phones (0\\\\d{8,9}).
- Email addresses: any value matching local@domain.tld (*@*.*) with any top-level domain (.com, .org, .io, .co.uk, etc.) maps to role "email". Use extract "regex" with pattern "[^\\\\s@]+@[^\\\\s@]+\\\\.[^\\\\s@]+" when embedded in text, or source "column" / extract "whole" when the entire column value is an email.
- Keys or column headers containing email/mail/e-mail also map to role "email".
- Map every meaningful part; use ignore only for noise.
- Each profile role (name, nationalId, phone, city, etc.) must appear at most once in fields[] unless it is phone/email/custom. Do not duplicate the same column or the same match rule.`;

        let importConfigState = { file: null, detected: null, schema: null, samples: [], sampleIndex: 0, mode: 'initial', patternSignature: null, schemaConfig: null };

        const SCHEMA_CONFIGS_KEY = 'deus_docs_schema_configs';

        const getSchemaConfigStorageKey = (file) => `${file?.name || 'unknown'}::${file?.size || 0}`;

        const loadPersistedSchemaConfig = (file) => {
            try {
                const all = JSON.parse(localStorage.getItem(SCHEMA_CONFIGS_KEY) || '{}');
                return all[getSchemaConfigStorageKey(file)] || null;
            } catch (e) {
                return null;
            }
        };

        const savePersistedSchemaConfig = (file, schemaConfig) => {
            if (!file || !schemaConfig) return;
            try {
                const all = JSON.parse(localStorage.getItem(SCHEMA_CONFIGS_KEY) || '{}');
                all[getSchemaConfigStorageKey(file)] = {
                    fileName: file.name,
                    fileSize: file.size,
                    updatedAt: Date.now(),
                    defaultSchema: schemaConfig.defaultSchema,
                    patterns: schemaConfig.patterns || {}
                };
                localStorage.setItem(SCHEMA_CONFIGS_KEY, JSON.stringify(all));
            } catch (e) {
                console.warn('Could not save schema config', e);
            }
        };

        const createEmptySchemaConfig = (defaultSchema) => ({
            defaultSchema,
            patterns: {}
        });

        const normalizeShapeToken = (s) => String(s || '')
            .replace(/\d{8,9}/g, '#ID#')
            .replace(/0\d{8,}/g, '#PH#')
            .replace(/\d+/g, '#N#')
            .replace(/\s+/g, ' ')
            .trim();

        const normalizeKeyShape = (key) => {
            const k = String(key || '').trim();
            if (!k) return 'KEY:EMPTY';
            if (k.startsWith('שבט')) return 'KEY:TRIBE';
            if (/^רח\b/.test(k)) return 'KEY:STREET';
            if (k.includes(' - ') && /\d{8,9}|#ID#/.test(normalizeShapeToken(k))) return 'KEY:NAME_ID';
            if (/טלפון|phone|mobile/i.test(k)) return 'KEY:PHONE';
            if (/עיר|city|יishuv/i.test(k)) return 'KEY:CITY';
            if (/שם|name/i.test(k)) return 'KEY:NAME';
            if (/ת\.?ז|id|מספר/i.test(k)) return 'KEY:ID';
            return 'KEY:' + normalizeShapeToken(k).slice(0, 36);
        };

        const normalizeValueShape = (val) => {
            const v = String(val || '').trim();
            if (!v) return 'VAL:EMPTY';
            if (v.startsWith('רח')) return 'VAL:STREET';
            if (v.includes(' - ') && /0\d|#PH#/.test(normalizeShapeToken(v))) return 'VAL:CONTACT_BLOCK';
            if (/^0\d/.test(v)) return 'VAL:PHONE';
            if (/^\d{8,9}$/.test(v)) return 'VAL:ID';
            return 'VAL:' + normalizeShapeToken(v).slice(0, 28);
        };

        const computeLineStructureSignature = (line) => {
            const text = String(line || '').trim();
            if (!text) return 'line:empty';
            const parts = [];
            if (/^[\{\[]/.test(text)) return 'line:json';
            if (/^[\u0590-\u05FF]/.test(text)) parts.push('hebrew');
            if (text.includes(' - ')) parts.push('dash');
            if (/\d{8,9}/.test(text)) parts.push('id');
            if (/^שבט\b/.test(text)) parts.push('tribe');
            if (/(^|\s)רח\b/.test(text)) parts.push('street');
            if (/0\d{8,}/.test(text)) parts.push('phone');
            if (/[\u0590-\u05FF].*:/.test(text)) parts.push('kv');
            if (text.includes('\t')) parts.push('tab');
            if (text.includes('|')) parts.push('pipe');
            if (text.includes(',')) parts.push('comma');
            if (!parts.length) parts.push('text');
            return 'line:' + parts.join('+');
        };

        const computeRecordSignature = (rawRecord) => {
            if (!rawRecord || typeof rawRecord !== 'object') return 'unknown';
            if (rawRecord._rawLine) {
                return computeLineStructureSignature(rawRecord._rawLine);
            }
            const pairs = Object.entries(rawRecord)
                .map(([k, v]) => `${normalizeKeyShape(k)}=${normalizeValueShape(v)}`)
                .sort();
            return 'kv:' + pairs.join('|');
        };

        const describeRecordSignature = (sample) => {
            if (!sample || typeof sample !== 'object') return 'Unknown pattern';
            if (sample._rawLine) return 'Text line';
            const parts = Object.keys(sample).map(k => {
                if (String(k).startsWith('שבט')) return 'Tribe (שבט)';
                if (String(k).includes(' - ')) return 'Name + ID block';
                if (String(sample[k]).startsWith('רח')) return 'Street (רח)';
                return String(k).slice(0, 28);
            });
            return parts.slice(0, 4).join(' · ') || 'Key-value record';
        };

        const schemaIsAllIgnored = (schema) => {
            if (!schema?.fields?.length) return true;
            return schema.fields.every(f => (f.role || 'custom') === 'ignore');
        };

        const makeSkipLineSchema = () => ({
            recordStructure: 'skip',
            recordDescription: 'Skip line — no profile fields',
            fields: [{ id: 'skip_line', label: 'Skip line', source: 'line', match: 'all', role: 'ignore', extract: 'whole' }]
        });

        const isImportMetadataLine = (rawRecord) => {
            const line = String(rawRecord?._rawLine || '').trim();
            if (!line || line.length < 3) return true;
            if (/^#/.test(line)) return true;
            if (/^(cleaned by|generated by|exported by|created by|---+|===+|\*\*\*|source:|file:|total:)/i.test(line)) return true;
            if (/doxbin\.com/i.test(line) && !/\d{9,13}/.test(line.replace(/\D/g, ''))) return true;
            if (/^[\W_]+$/.test(line)) return true;
            return false;
        };

        const registerSkipPattern = (schemaConfig, signature, sample, label) => {
            registerPatternSchema(schemaConfig, signature, makeSkipLineSchema(), sample, label || 'Skip line');
            if (schemaConfig.patterns?.[signature]) {
                schemaConfig.patterns[signature].skip = true;
            }
        };

        const resumeImportAfterPatternSave = async (file, schemaConfig) => {
            stopImportConfigProgressSimulation();
            importState.analysisProgress = 0;
            importState.analysisLabel = '';
            lastAnalysisStatusLabel = '';
            importState.paused = false;
            importState.running = true;
            importState.phase = 'extracting';
            importState.statusMessage = schemaIsAllIgnored(importConfigState.schema)
                ? 'Skipping non-profile lines…'
                : 'Resuming import with new pattern…';
            importState.pipelineMeta = importState.pipelineMeta || {};
            importState.pipelineMeta.schemaConfig = schemaConfig;
            saveImportJob();
            await clearAnalysisJob();
            closeImportConfigModal();
            document.getElementById('importBar')?.classList.remove('pattern-needed', 'analysis-done', 'analyzing', 'awaiting_file');
            document.getElementById('importBarCenter')?.classList.remove('is-analysis');
            document.getElementById('importAnalysisSpinner')?.classList.add('hidden');
            document.getElementById('importConfigureBtn')?.classList.add('hidden');
            setImportStatusMessage(importState.statusMessage, { active: true, animate: false });
            updateImportUi();
        };

        const getUncoveredKvKeys = (rawRecord, schema) => {
            if (!rawRecord || rawRecord._rawLine || !schema?.fields?.length) return [];
            const uncovered = [];
            for (const [k, v] of Object.entries(rawRecord)) {
                let covered = false;
                for (const rule of schema.fields) {
                    if (rule.role === 'ignore') continue;
                    if (rule.source === 'column') continue;
                    if (schemaRuleMatches(rule, k, v)) { covered = true; break; }
                }
                if (!covered) uncovered.push(k);
            }
            return uncovered;
        };

        const registerPatternSchema = (schemaConfig, signature, schema, sample, label) => {
            if (!schemaConfig) return;
            if (!schemaConfig.patterns) schemaConfig.patterns = {};
            schemaConfig.patterns[signature] = {
                signature,
                label: label || describeRecordSignature(sample),
                schema: JSON.parse(JSON.stringify(schema)),
                samplePreview: sample,
                updatedAt: Date.now(),
                useCount: (schemaConfig.patterns[signature]?.useCount || 0)
            };
        };

        const resolveSchemaForRecord = (rawRecord, schemaConfig) => {
            const signature = computeRecordSignature(rawRecord);
            const pattern = schemaConfig?.patterns?.[signature];
            if (pattern?.schema) {
                return { schema: pattern.schema, signature, fromPattern: true };
            }
            return {
                schema: schemaConfig?.defaultSchema || importState.schemaMapping,
                signature,
                fromPattern: false
            };
        };

        const getKnownKeyShapes = (schemaConfig) => {
            const shapes = new Set();
            Object.values(schemaConfig?.patterns || {}).forEach(p => {
                const sample = p.samplePreview;
                if (sample && typeof sample === 'object' && !sample._rawLine) {
                    Object.keys(sample).forEach(k => shapes.add(normalizeKeyShape(k)));
                }
            });
            return shapes;
        };

        const getNovelKeyShapes = (rawRecord, schemaConfig) => {
            if (!rawRecord || rawRecord._rawLine) return [];
            const known = getKnownKeyShapes(schemaConfig);
            return Object.keys(rawRecord).filter(k => !known.has(normalizeKeyShape(k)));
        };

        const recordNeedsPatternConfig = (rawRecord, schemaConfig) => {
            const signature = computeRecordSignature(rawRecord);
            if (schemaConfig?.patterns?.[signature]) return null;

            if (isImportMetadataLine(rawRecord)) {
                registerSkipPattern(schemaConfig, signature, rawRecord, 'Header / metadata line');
                savePersistedSchemaConfig(importState.sessionFile, schemaConfig);
                return null;
            }

            const novelKeys = getNovelKeyShapes(rawRecord, schemaConfig);
            const schema = schemaConfig?.defaultSchema || importState.schemaMapping;
            if (!schema) return { signature, rawRecord, uncovered: novelKeys, reason: 'no_default_schema' };
            const rec = applySchemaMapping(rawRecord, schema, importConfigState.file || importState.sessionFile, { format: 'schema', table: '', columns: [] });
            const uncovered = getUncoveredKvKeys(rawRecord, schema);
            const weak = !rec || (!isValidPersonName(rec?.name) && !(rec?.matchKeys?.phones?.length) && !(rec?.matchKeys?.emails?.length) && !(rec?.customFields || []).some(f => /national id|id|email|phone/i.test(String(f.title))));
            if (rawRecord?._rawLine && rec && !weak) {
                registerPatternSchema(schemaConfig, signature, schema, rawRecord, describeRecordSignature(rawRecord));
                savePersistedSchemaConfig(importState.sessionFile, schemaConfig);
                return null;
            }
            if (novelKeys.length > 0 || uncovered.length > 0 || weak) {
                return {
                    signature,
                    rawRecord,
                    uncovered: [...new Set([...novelKeys, ...uncovered])],
                    reason: novelKeys.length ? 'new_query_fields' : uncovered.length ? 'unknown_fields' : 'weak_mapping'
                };
            }
            return null;
        };

        const shufflePick = (arr, n) => {
            const copy = [...arr];
            for (let i = copy.length - 1; i > 0; i--) {
                const j = Math.floor(Math.random() * (i + 1));
                [copy[i], copy[j]] = [copy[j], copy[i]];
            }
            return copy.slice(0, n);
        };

        const parseJsonRecordsFromText = (text) => {
            const trimmed = text.trim();
            if (!trimmed) return [];
            try {
                const data = JSON.parse(trimmed);
                if (Array.isArray(data)) return data.filter(r => r && typeof r === 'object');
                if (data && typeof data === 'object') {
                    const arrKey = Object.keys(data).find(k => Array.isArray(data[k]) && data[k].length);
                    if (arrKey) return data[arrKey].filter(r => r && typeof r === 'object');
                    return [data];
                }
            } catch (e) { /* NDJSON below */ }
            const rows = [];
            for (const line of text.split(/\r?\n/)) {
                const l = line.trim();
                if (!l) continue;
                try {
                    const obj = JSON.parse(l);
                    if (obj && typeof obj === 'object') rows.push(obj);
                } catch (err) { /* skip */ }
            }
            return rows;
        };

        const extractImportSamples = async (file, detected, count = 8) => {
            const sampleBytes = Math.min(file.size, file.size > 20 * 1024 * 1024 ? 4 * 1024 * 1024 : 2 * 1024 * 1024);
            let text;
            try { text = await file.slice(0, sampleBytes).text(); }
            catch (e) {
                const buf = await file.slice(0, sampleBytes).arrayBuffer();
                text = new TextDecoder('utf-8', { fatal: false }).decode(buf);
            }

            if (detected?.format === 'json' || detected?.format === 'json_kv' || /^\s*[\[{]/.test(text)) {
                const rows = parseJsonRecordsFromText(text);
                if (rows.length) return shufflePick(rows, Math.min(count, rows.length));
            }

            if (detected?.format === 'sqlite') {
                try {
                    const { db } = await openSqliteDatabase(file);
                    const tables = getSqliteUserTables(db);
                    if (tables.length) {
                        const targetTable = tables[0].name;
                        const safeName = String(targetTable).replace(/"/g, '""');
                        const res = db.exec(`SELECT * FROM "${safeName}" LIMIT ${Math.max(count * 2, 50)}`);
                        if (res.length && res[0].values.length) {
                            const cols = res[0].columns;
                            const rows = res[0].values.map(vals => {
                                const obj = {};
                                cols.forEach((c, i) => { obj[c] = vals[i] ?? ''; });
                                return obj;
                            }).filter(r => Object.values(r).some(v => String(v).trim()));
                            db.close();
                            if (rows.length) return shufflePick(rows, Math.min(count, rows.length));
                        }
                    }
                    db.close();
                } catch (e) {
                    console.warn('SQLite sample extraction failed', e);
                    return [{ _error: `SQLite sample extraction failed: ${e.message || e.toString()}` }];
                }
            }

            if (detected?.format === 'csv' || detected?.format === 'tsv' || detected?.importMode === 'structured') {
                const delim = detected?.delim || (detected?.format === 'tsv' ? '\t' : ',');
                const lines = text.split(/\r?\n/).filter(l => l.trim()).slice(0, 200);
                if (lines.length >= 2) {
                    const cols = parseDelimitedLine(lines[0], delim);
                    const rows = lines.slice(1, 40).map(line => {
                        const vals = parseDelimitedLine(line, delim);
                        const obj = {};
                        cols.forEach((c, i) => { obj[c] = vals[i] ?? ''; });
                        return obj;
                    }).filter(r => Object.values(r).some(v => String(v).trim()));
                    if (rows.length) return shufflePick(rows, Math.min(count, rows.length));
                }
            }

            const lines = text.split(/\r?\n/).filter(l => l.trim().length > 3);
            return shufflePick(lines, Math.min(count, lines.length)).map(l => ({ _rawLine: l }));
        };

        const parseSchemaJson = (text) => {
            if (!text) return null;
            let raw = text.trim();
            const fence = raw.match(/```(?:json)?\s*([\s\S]*?)```/);
            if (fence) raw = fence[1].trim();
            const start = raw.indexOf('{');
            const end = raw.lastIndexOf('}');
            if (start >= 0 && end > start) raw = raw.slice(start, end + 1);
            try {
                const parsed = JSON.parse(raw);
                return parsed.schema || parsed;
            } catch (e) {
                console.error('Schema JSON parse failed', e);
                return null;
            }
        };

        const mergeHebrewSchemaHeuristics = (schema, samples) => {
            if (!schema) schema = { recordStructure: 'json_kv_object', fields: [] };
            if (!Array.isArray(schema.fields)) schema.fields = [];
            const hasRole = (role, match) => schema.fields.some(f => f.role === role && (!match || f.match === match));

            const inspectKv = (k, v) => {
                const key = String(k || '').trim();
                const val = String(v || '').trim();
                if (key.startsWith('שבט') && !hasRole('tribe', 'key_prefix:שבט')) {
                    schema.fields.push({ id: 'heb_tribe_' + schema.fields.length, label: 'Tribe (שבט)', source: 'kv_key', match: 'key_prefix:שבט', role: 'tribe', extract: 'whole', example: key });
                }
                if (val.startsWith('רח') && !hasRole('street', 'value_prefix:רח')) {
                    schema.fields.push({ id: 'heb_street_' + schema.fields.length, label: 'Street (רח)', source: 'kv_value', match: 'value_prefix:רח', role: 'street', extract: 'whole', example: val });
                }
                if (/\b\d{8,9}\b/.test(key) && !hasRole('nationalId')) {
                    schema.fields.push({ id: 'heb_id_' + schema.fields.length, label: 'National ID (in key)', source: 'kv_key', match: 'all', role: 'nationalId', extract: 'regex', pattern: '\\b\\d{8,9}\\b', example: key });
                }
                if (/0\d{8,9}/.test(val) && !hasRole('phone')) {
                    schema.fields.push({ id: 'heb_phone_' + schema.fields.length, label: 'Phone (in value)', source: 'kv_value', match: 'all', role: 'phone', extract: 'regex', pattern: '0\\d{8,9}', example: val });
                }
                if (key.includes(' - ') && !hasRole('name')) {
                    schema.fields.push({ id: 'heb_name_' + schema.fields.length, label: 'Name (before ID in key)', source: 'kv_key', match: 'all', role: 'name', extract: 'before_separator', separator: ' - ', example: key });
                }
                if (val.includes(' - ') && !hasRole('city')) {
                    schema.fields.push({ id: 'heb_city_' + schema.fields.length, label: 'City (middle segment)', source: 'kv_value', match: 'all', role: 'city', extract: 'segment', separator: ' - ', segmentIndex: 1, example: val });
                }
                if (val.includes(' - ') && !hasRole('parentName')) {
                    schema.fields.push({ id: 'heb_parent_' + schema.fields.length, label: 'Parent / guardian (first segment)', source: 'kv_value', match: 'all', role: 'parentName', extract: 'segment', separator: ' - ', segmentIndex: 0, example: val });
                }
                const emailSample = extractEmailFromValue(val) || (isEmailFormValue(val) ? val : '');
                if (emailSample && !hasRole('email')) {
                    schema.fields.push({
                        id: 'auto_email_' + schema.fields.length,
                        label: 'Email',
                        source: 'kv_value',
                        match: 'all',
                        role: 'email',
                        extract: isEmailFormValue(val) ? 'whole' : 'regex',
                        pattern: isEmailFormValue(val) ? undefined : EMAIL_EXTRACT_PATTERN,
                        example: emailSample
                    });
                }
                if (/e?-?mail|e_mail|דוא|דוא"ל/i.test(key) && !hasRole('email')) {
                    schema.fields.push({
                        id: 'auto_email_key_' + schema.fields.length,
                        label: 'Email',
                        source: 'kv_value',
                        match: 'key_contains:mail',
                        role: 'email',
                        extract: 'regex',
                        pattern: EMAIL_EXTRACT_PATTERN,
                        example: emailSample || val
                    });
                }
            };

            const ensureEmailColumnsInSchema = () => {
                if (schema.fields.some(f => f.role === 'email' && f.source === 'column')) return;
                const colNames = new Set();
                for (const sample of samples) {
                    if (!sample || sample._rawLine || typeof sample !== 'object') continue;
                    Object.keys(sample).forEach(k => colNames.add(k));
                }
                colNames.forEach(col => {
                    if (schema.fields.some(f => f.role === 'email' && f.column === col)) return;
                    const colSamples = samples.filter(s => s && !s._rawLine).slice(0, 24);
                    const emailHits = colSamples.filter(s => isEmailFormValue(s[col]) || extractEmailFromValue(s[col])).length;
                    if (emailHits < Math.max(2, Math.ceil(colSamples.length * 0.35))) return;
                    const example = colSamples.map(s => extractEmailFromValue(s[col]) || s[col]).find(v => isEmailFormValue(v) || extractEmailFromValue(v)) || '';
                    schema.fields.push({
                        id: 'auto_email_col_' + schema.fields.length,
                        label: col,
                        source: 'column',
                        column: col,
                        match: 'column:' + col,
                        role: 'email',
                        extract: 'whole',
                        example
                    });
                });
            };

            for (const sample of samples) {
                if (sample?._rawLine) {
                    const lineSchema = buildDelimitedRawLineSchema(sample._rawLine);
                    if (lineSchema?.fields?.length) {
                        lineSchema.fields.forEach(f => {
                            if (!schema.fields.some(x => x.id === f.id || (x.role === f.role && x.segmentIndex === f.segmentIndex))) {
                                schema.fields.push(f);
                            }
                        });
                        if (!schema.recordStructure) schema.recordStructure = 'delimited_row';
                    }
                } else if (sample && typeof sample === 'object') {
                    Object.entries(sample).forEach(([k, v]) => inspectKv(k, v));
                }
            }
            ensureEmailColumnsInSchema();
            if (!schema.recordStructure) {
                schema.recordStructure = samples[0]?._rawLine ? 'delimited_row' : 'json_kv_object';
            }
            return schema;
        };

        const buildHeuristicSchema = (samples, detected) => {
            const rawLine = samples.find(s => s?._rawLine)?._rawLine;
            if (rawLine) {
                const lineSchema = buildDelimitedRawLineSchema(rawLine);
                if (lineSchema) return mergeHebrewSchemaHeuristics(lineSchema, samples);
            }
            let schema = { recordStructure: 'json_kv_object', recordDescription: 'Heuristic mapping', fields: [] };
            if (detected?.columns?.length) {
                schema.recordStructure = 'delimited_row';
                const seenCols = new Set();
                const uniqueColumns = detected.columns.filter(col => {
                    const key = String(col).toLowerCase();
                    if (seenCols.has(key)) return false;
                    seenCols.add(key);
                    return true;
                });
                schema.fields = uniqueColumns.map((col, i) => {
                    const role = inferColumnRoleFromSamples(col, samples);
                    return {
                        id: 'col_' + i,
                        label: col,
                        source: 'column',
                        column: col,
                        match: 'column:' + col,
                        role,
                        extract: 'whole',
                        example: String(samples[0]?.[col] ?? '')
                    };
                });
            } else if (samples[0] && typeof samples[0] === 'object' && !samples[0]._rawLine) {
                schema.recordStructure = 'json_kv_object';
                const keys = Object.keys(samples[0]);
                schema.fields = keys.map((k, i) => ({
                    id: 'kv_' + i,
                    label: k,
                    source: 'kv_key',
                    match: 'all',
                    role: inferColumnRoleFromSamples(k, samples.map(s => ({ [k]: s[k] }))),
                    extract: 'whole',
                    example: String(samples[0][k] ?? '')
                }));
            }
            return mergeHebrewSchemaHeuristics(schema, samples);
        };

        const analyzeImportSchemaWithAi = async (file, detected, samples, signal) => {
            setImportAnalysisProgress?.(importState.analysisProgress || 28, 'Detecting fields from samples…');
            let schema = normalizeImportSchemaFields(
                buildHeuristicSchema(samples, detected),
                { demoteExtras: true }
            ).schema;
            const heuristicScore = scoreHeuristicSchema(schema, samples);
            if (heuristicScore >= 0.68) {
                return schema;
            }

            const userContent = [
                `FILE: ${file.name} (${formatBytes(file.size)})`,
                `DETECTED FORMAT: ${detected.label} (${detected.format})`,
                `SAMPLE COUNT: ${samples.length}`,
                detected?.columns?.length ? `COLUMNS: ${detected.columns.join(', ')}` : '',
                '',
                '--- SAMPLES (JSON) ---',
                JSON.stringify(samples.slice(0, 8), null, 2)
            ].filter(Boolean).join('\n');
            try {
                const response = await callDocsAiWithRetry(SCHEMA_ANALYSIS_PROMPT, userContent, signal);
                const aiSchema = parseSchemaJson(response);
                if (aiSchema?.fields?.length) {
                    schema = mergeHebrewSchemaHeuristics(aiSchema, samples);
                }
            } catch (e) {
                if (e.name === 'AbortError') throw e;
                console.warn('AI schema analysis failed, using heuristics', e);
            }
            return normalizeImportSchemaFields(schema, { demoteExtras: true }).schema;
        };

        const schemaRuleMatches = (rule, key, value) => {
            const m = rule.match || 'all';
            if (m === 'all') return true;
            if (m.startsWith('key_prefix:')) return String(key).trim().startsWith(m.slice(11));
            if (m.startsWith('value_prefix:')) return String(value).trim().startsWith(m.slice(13));
            if (m.startsWith('key_contains:')) return String(key).includes(m.slice(13));
            if (m.startsWith('value_contains:')) return String(value).includes(m.slice(15));
            if (m.startsWith('column:')) return false;
            return true;
        };

        const extractSchemaValue = (text, rule) => {
            let t = String(text || '').trim();
            if (!t) return '';
            if (rule.extract === 'whole') {
                if (rule.match === 'key_prefix:שבט') return t.replace(/^שבט\s*/, '').trim();
                if (rule.match === 'value_prefix:רח') return t.replace(/^רח\s*/, '').trim();
                return t;
            }
            if (rule.extract === 'before_separator' && rule.separator) {
                const idx = t.indexOf(rule.separator);
                return idx >= 0 ? t.slice(0, idx).trim() : t;
            }
            if (rule.extract === 'segment' && rule.separator) {
                const parts = t.split(rule.separator).map(s => s.trim()).filter(Boolean);
                return parts[rule.segmentIndex ?? 0] || '';
            }
            if (rule.extract === 'regex' && rule.pattern) {
                try {
                    const re = new RegExp(rule.pattern);
                    const m = t.match(re);
                    return m ? (m[1] || m[0]).trim() : '';
                } catch (e) { return ''; }
            }
            return t;
        };

        const resolveSchemaFieldExample = (field, sample) => {
            if (!field) return '';
            const fallback = String(field.example ?? '').trim();
            if (!sample || typeof sample !== 'object') return fallback;

            const tryExtract = (text) => {
                const val = extractSchemaValue(String(text ?? ''), field);
                return val ? String(val).trim() : '';
            };

            const colFromMatch = field.match?.startsWith('column:') ? field.match.slice(7).trim() : '';
            const colName = field.column || colFromMatch || field.label;

            if (colName && sample[colName] !== undefined) {
                const val = tryExtract(sample[colName]);
                if (val) return val;
                if (sample[colName] === '') return ''; // explicitly return empty string if the sample data is empty
            }

            if (sample._rawLine) {
                const line = String(sample._rawLine);
                const appliesToLine = !field.source || field.source === 'line' || field.source === 'kv_key' || field.source === 'kv_value' || field.source === 'column';
                if (appliesToLine && schemaRuleMatches(field, line, line)) {
                    const val = tryExtract(line);
                    if (val) return val;
                }
            }

            if (field.source === 'kv_key' || field.source === 'kv_value' || (!field.source && !field.column && !colFromMatch)) {
                for (const [k, v] of Object.entries(sample)) {
                    if (k === '_rawLine' || k === '_table') continue;
                    if (!schemaRuleMatches(field, k, v)) continue;
                    const text = field.source === 'kv_key' ? k : String(v ?? '');
                    const val = tryExtract(text);
                    if (val) return val;
                }
            }

            for (const [k, v] of Object.entries(sample)) {
                if (k === '_rawLine' || k === '_table') continue;
                if (field.column && String(field.column).toLowerCase() !== String(k).toLowerCase()) continue;
                if (field.label && !field.column && String(field.label).toLowerCase() !== String(k).toLowerCase()) continue;
                const val = tryExtract(v);
                if (val) return val;
            }

            return fallback;
        };

        const refreshSchemaFieldExamples = (schema, sample) => {
            if (!schema?.fields?.length || !sample) return;
            schema.fields.forEach(f => {
                f.example = resolveSchemaFieldExample(f, sample);
            });
        };

        const formatSchemaFieldExampleHtml = (value) => {
            const s = String(value ?? '').trim();
            if (!s) return '<span class="import-config-example-empty">—</span>';
            const clipped = s.length > 120 ? s.slice(0, 117) + '…' : s;
            return escapeHtml(clipped);
        };

        const updateImportConfigIgnoredRowStyles = () => {
            document.querySelectorAll('.import-config-fields tbody tr[data-field-id]').forEach(row => {
                const id = row.getAttribute('data-field-id');
                const picker = row.querySelector('.import-config-role-picker');
                const field = importConfigState.schema?.fields?.find(f => f.id === id);
                const role = picker?.getAttribute('data-role') || field?.role || 'custom';
                const ignored = role === 'ignore';
                row.classList.toggle('is-ignored-row', ignored);
                picker?.classList.toggle('is-ignored-role', ignored);
            });
        };

        const applySchemaRole = (persona, role, val, label) => {
            if (!val || role === 'ignore') return;
            switch (role) {
                case 'name':
                    if (!persona.name) persona.name = val;
                    else if (persona.name !== val) persona.aliases = persona.aliases ? persona.aliases + ' · ' + val : val;
                    break;
                case 'firstName':
                case 'lastName':
                    persona.name = persona.name ? `${persona.name} ${val}`.trim() : val;
                    break;
                case 'nationalId':
                    pushCustomField(persona, 'National ID', val);
                    break;
                case 'phone': {
                    const norm = val.replace(/\D/g, '');
                    const exists = persona.matchKeys.phones.some(p => String(p).replace(/\D/g, '') === norm && norm.length >= 7);
                    if (!exists) {
                        persona.matchKeys.phones.push(val);
                        persona.contact = persona.contact ? persona.contact + ' · ' + val : val;
                    }
                    break;
                }
                case 'email': {
                    const email = extractEmailFromValue(val) || String(val || '').trim().toLowerCase();
                    if (!email) break;
                    const exists = persona.matchKeys.emails.some(e => e.trim().toLowerCase() === email);
                    if (!exists) {
                        persona.matchKeys.emails.push(email);
                        persona.contact = persona.contact ? persona.contact + ' · ' + email : email;
                    }
                    break;
                }
                case 'gender':
                    pushCustomField(persona, 'Gender', normalizeGenderDisplay(val));
                    break;
                case 'age':
                    pushCustomField(persona, 'Age', String(val).replace(/[^\d]/g, '') || val);
                    break;
                case 'dob':
                    persona.dob = val;
                    break;
                case 'street':
                    pushCustomField(persona, 'Street', val);
                    persona.location = persona.location ? persona.location + ', ' + val : val;
                    break;
                case 'city':
                    pushCustomField(persona, 'City', val);
                    if (!persona.location) persona.location = val;
                    break;
                case 'tribe':
                    pushCustomField(persona, 'Tribe', val);
                    break;
                case 'parentName':
                    pushCustomField(persona, 'Parent / Guardian', val);
                    break;
                case 'neighborhood':
                    pushCustomField(persona, 'Neighborhood', val);
                    break;
                case 'houseNumber':
                    pushCustomField(persona, 'House Number', val);
                    break;
                case 'website':
                case 'facebook':
                case 'facebookUrl':
                    applyWebsiteOrSocialLinkToPersona(persona, val);
                    break;
                default:
                    if (/url|link|website|social|profile/i.test(String(label || '')) || extractWebUrl(val)) {
                        applyWebsiteOrSocialLinkToPersona(persona, val);
                    } else {
                        pushCustomField(persona, label || role, val);
                    }
            }
        };

        const applySchemaMapping = (rawRecord, schema, file, batch) => {
            if (!schema?.fields?.length) return null;
            const persona = {
                type: 'person',
                name: '',
                matchKeys: { emails: [], phones: [], usernames: [], fbIds: [] },
                customFields: [],
                links: [],
                tags: ['Imported', file?.name || ''].filter(Boolean),
                contact: '', bio: '', location: '', website: '', dob: '', aliases: ''
            };

            if (rawRecord?._rawLine) {
                const line = String(rawRecord._rawLine);
                for (const rule of schema.fields) {
                    if (rule.role === 'ignore') continue;
                    const appliesToLine = !rule.source || rule.source === 'line' || rule.source === 'kv_key' || rule.source === 'kv_value' || rule.source === 'column';
                    if (!appliesToLine) continue;
                    if (!schemaRuleMatches(rule, line, line)) continue;
                    const val = extractSchemaValue(line, rule);
                    if (val) applySchemaRole(persona, rule.role, val, rule.label);
                }
            } else if (schema.recordStructure === 'json_kv_object' || (!schema.recordStructure && rawRecord && !Array.isArray(rawRecord))) {
                for (const rule of schema.fields) {
                    if (rule.role === 'ignore') continue;
                    if (rule.source === 'column') continue;
                    for (const [k, v] of Object.entries(rawRecord)) {
                        if (!schemaRuleMatches(rule, k, v)) continue;
                        const text = rule.source === 'kv_key' ? k : String(v ?? '');
                        const val = extractSchemaValue(text, rule);
                        if (val) applySchemaRole(persona, rule.role, val, rule.label);
                    }
                }
            } else {
                for (const rule of schema.fields) {
                    if (rule.role === 'ignore') continue;
                    const col = rule.column || rule.label;
                    if (col && rawRecord[col] != null) {
                        const val = extractSchemaValue(String(rawRecord[col]), rule);
                        if (val) applySchemaRole(persona, rule.role, val, rule.label);
                    }
                }
            }

            professionalizeMappedPersona(persona, rawRecord);
            const columns = schema.fields.map(f => f.column).filter(Boolean);
            return finalizeImportRecord(persona, columns, rawRecord, file, batch || { format: 'schema', formatLabel: 'Schema mapped', table: file?.name, columns }, { fast: true });
        };

        const buildSchemaPreview = (sample, schema) => {
            if (schemaIsAllIgnored(schema) || schema?.recordStructure === 'skip') {
                return [];
            }
            const rec = applySchemaMapping(sample, schema, importConfigState.file, { format: 'schema', table: importConfigState.file?.name, columns: [] });
            return buildPersonPreviewItems(rec);
        };

        const renderImportConfigPreviewHtml = (sample, schema) => {
            if (schemaIsAllIgnored(schema) || schema?.recordStructure === 'skip') {
                return '<div class="import-config-desc">All fields ignored — these lines will be skipped during import (no profile created).</div>';
            }
            return renderImportPreviewItemsHtml(buildSchemaPreview(sample, schema));
        };

        const getSchemaFromConfigUi = () => {
            if (!importConfigState.schema?.fields?.length) {
                throw new Error('No field mapping available.');
            }
            const schema = JSON.parse(JSON.stringify(importConfigState.schema));
            document.querySelectorAll('.import-config-role-picker[data-schema-field-id]').forEach(picker => {
                const id = picker.getAttribute('data-schema-field-id');
                const role = picker.getAttribute('data-role');
                const field = schema.fields.find(f => f.id === id);
                if (field && role) field.role = role;
            });
            return normalizeImportSchemaFields(schema, { demoteExtras: true }).schema;
        };

        const resolveImportConfigFile = async () => {
            if (importConfigState.file) return importConfigState.file;
            if (importState.sessionFile
                && importState.sessionFile.name === importState.fileName
                && importState.sessionFile.size === importState.fileSize) {
                return importState.sessionFile;
            }
            const fromAnalysis = await resolveAnalysisFile(loadAnalysisJob());
            if (fromAnalysis) return fromAnalysis;
            const importJob = loadImportJob();
            if (importJob?.storedInIdb && importJob.id) {
                const stored = await idbGetFile(importJob.id);
                const file = fileFromIdbEntry(stored, importJob);
                if (file) return file;
            }
            return null;
        };

        const closeImportConfigModal = () => {
            stopImportConfigProgressSimulation();
            closeAllImportConfigRoleMenus();
            showImportConfigOverlay(false);
        };

        let importConfigProgressSim = null;
        let importConfigActiveRolePicker = null;

        const beginHeaderImportAnalysis = async (file, label = 'Starting analysis…', options = {}) => {
            if (!options.resume) {
                lastAnalysisStatusLabel = '';
                importState.analysisJobId = null;
            }
            importState.fileName = file?.name || importState.fileName || '';
            importState.fileSize = file?.size || importState.fileSize || 0;
            importState.phase = 'analyzing';
            importState.analysisProgress = options.resume ? (importState.analysisProgress || 0) : 0;
            importState.analysisLabel = label;
            importState.analysisAbortController = new AbortController();
            clearImportCompletionDismissTimer();
            setImportBarVisible(true);
            document.getElementById('importBar')?.classList.remove('minimized', 'done', 'stopped', 'error', 'awaiting_file', 'analysis-done');
            document.getElementById('importConfigureBtn')?.classList.add('hidden');
            setImportAnalysisProgress(importState.analysisProgress, label);
            if (file && !options.resume) {
                await prepareAnalysisPersistence(file);
            } else {
                await saveAnalysisJob();
            }
            updateImportUi();
        };

        const completeHeaderImportAnalysis = async (message = 'Field mapping ready') => {
            stopImportConfigProgressSimulation();
            const isPatternFlow = importConfigState.mode === 'mid_import' || importConfigState.mode === 'pattern';
            importState.phase = isPatternFlow ? 'awaiting_pattern_config' : 'awaiting_config';
            importState.analysisProgress = 100;
            importState.analysisLabel = isPatternFlow
                ? 'New pattern mapped — save pattern & continue import'
                : message;
            importState.analysisResumeStage = 'done';
            importState.analysisAbortController = null;
            importState.paused = true;
            setImportAnalysisProgress(100, importState.analysisLabel);
            document.getElementById('importBar')?.classList.remove('analyzing', 'awaiting_file', 'analysis-done');
            if (isPatternFlow) {
                document.getElementById('importBar')?.classList.add('pattern-needed');
                importState.statusMessage = importState.analysisLabel;
                saveImportJob();
            } else {
                document.getElementById('importBar')?.classList.add('analysis-done');
            }
            await saveAnalysisJob();
            updateImportUi();
            if (isPatternFlow && importConfigState.schema?.fields?.length && !IS_BACKGROUND_IMPORT) {
                showImportConfigOverlay(true);
                renderImportConfigUi();
            }
        };

        const runImportAnalysisPipeline = async (file, options = {}) => {
            if (isImportWorkflowDismissed()) return;
            if (!canClaimImportRunner()) return;
            startRunnerLockHeartbeat();
            importConfigState.file = file;
            importState.sessionFile = file;

            if (!importConfigState.detected) {
                importState.analysisResumeStage = 'detecting';
                setImportAnalysisProgress(15, 'Detecting file format…');
                importConfigState.detected = importState.importDetected || await detectDatabaseFormat(file);
                await saveAnalysisJob();
            }

            let isPattern = options.isPattern || importConfigState.mode === 'mid_import';
            if (importConfigState.detected?.importMode === 'structured' && importConfigState.mode !== 'initial') {
                importConfigState.mode = 'initial';
                isPattern = false;
            }

            try {
                if (isPattern) {
                    if (!importConfigState.schema) {
                        importState.analysisResumeStage = 'heuristic';
                        await saveAnalysisJob();
                        const samples = importConfigState.samples?.length ? importConfigState.samples : [];
                        if (samples[0] && isImportMetadataLine(samples[0])) {
                            importConfigState.schema = makeSkipLineSchema();
                        } else {
                            setImportAnalysisProgress(35, 'Detecting fields from samples…');
                            importConfigState.schema = await analyzeImportSchemaWithAi(file, importConfigState.detected, samples, getImportAnalysisSignal());
                        }
                    }
                    await completeHeaderImportAnalysis('Mapping ready');
                    return;
                }

                if (!importConfigState.schemaConfig) {
                    const persisted = loadPersistedSchemaConfig(file);
                    importConfigState.schemaConfig = persisted
                        ? { defaultSchema: persisted.defaultSchema, patterns: persisted.patterns || {} }
                        : null;
                    await saveAnalysisJob();
                }

                if (!importConfigState.samples?.length) {
                    importState.analysisResumeStage = 'sampling';
                    await saveAnalysisJob();
                    setImportAnalysisProgress(22, 'Reading sample records…');
                    await yieldToMainThread();
                    importConfigState.samples = await extractImportSamples(file, importConfigState.detected, 8);
                    if (!importConfigState.samples.length) throw new Error('Could not extract sample records from this file.');
                    await saveAnalysisJob();
                }

                if (!importConfigState.schema) {
                    importState.analysisResumeStage = 'heuristic';
                    await saveAnalysisJob();
                    setImportAnalysisProgress(30, 'Detecting fields from column names and sample values…');
                    await yieldToMainThread();
                    const heuristic = normalizeImportSchemaFields(
                        buildHeuristicSchema(importConfigState.samples, importConfigState.detected),
                        { demoteExtras: true }
                    ).schema;
                    const heuristicScore = scoreHeuristicSchema(heuristic, importConfigState.samples);
                    if (heuristicScore >= 0.68) {
                        importConfigState.schema = heuristic;
                        await saveAnalysisJob();
                    } else {
                        importState.analysisResumeStage = 'ai';
                        await saveAnalysisJob();
                        setImportAnalysisProgress(42, 'Refining field mapping with AI…');
                        startImportConfigProgressSimulation(42, 90, 60000);
                        importConfigState.schema = await analyzeImportSchemaWithAi(
                            file,
                            importConfigState.detected,
                            importConfigState.samples,
                            getImportAnalysisSignal()
                        );
                        await saveAnalysisJob();
                    }
                }

                await completeHeaderImportAnalysis('Field mapping ready');
            } catch (e) {
                if (isImportWorkflowDismissed()) return;
                if (e.name === 'AbortError') return;
                if (isPattern) {
                    importConfigState.schema = normalizeImportSchemaFields(
                        buildHeuristicSchema(
                            importConfigState.samples || [],
                            importConfigState.detected || { format: 'json' }
                        ),
                        { demoteExtras: true }
                    ).schema;
                    await completeHeaderImportAnalysis('Using heuristic mapping');
                    return;
                }
                stopImportConfigProgressSimulation();
                importState.phase = 'error';
                importState.analysisProgress = 100;
                importState.analysisLabel = e.message || 'Analysis failed';
                setAnalysisStatusLabel(importState.analysisLabel, { animate: false });
                document.getElementById('importBar')?.classList.remove('analyzing');
                document.getElementById('importBar')?.classList.add('error');
                await saveAnalysisJob();
                updateImportUi();
            } finally {
                if (importState.phase !== 'analyzing' && !importState.running) {
                    stopRunnerLockHeartbeat();
                }
            }
        };

        const setImportAnalysisProgress = (percent, label) => {
            importState.analysisProgress = Math.max(0, Math.min(100, Math.round(percent)));
            const bar = document.getElementById('importProgressBar');
            if (bar) bar.style.width = importState.analysisProgress + '%';
            if (label) {
                setAnalysisStatusLabel(label);
            } else if (importState.phase === 'analyzing' || importState.phase === 'awaiting_config' || importState.phase === 'awaiting_analysis_file') {
                setAnalysisStatusLabel(importState.analysisLabel || 'Analyzing…', { animate: true });
            } else {
                setImportStatsText(`${importState.analysisProgress}%`, { animate: true });
            }
        };

        const startImportConfigProgressSimulation = (from, to, ms = 40000) => {
            stopImportConfigProgressSimulation();
            const start = Date.now();
            importConfigProgressSim = setInterval(() => {
                const elapsed = Date.now() - start;
                const t = Math.min(1, elapsed / ms);
                const eased = from + (to - from) * (1 - Math.pow(1 - t, 2));
                setImportAnalysisProgress(eased, importState.analysisLabel || 'Analyzing with AI…');
            }, 120);
        };

        const stopImportConfigProgressSimulation = () => {
            if (importConfigProgressSim) {
                clearInterval(importConfigProgressSim);
                importConfigProgressSim = null;
            }
        };

        const closeAllImportConfigRoleMenus = () => {
            document.getElementById('importConfigRoleMenuPortal')?.classList.add('hidden');
            document.querySelectorAll('.import-config-role-btn').forEach(btn => btn.setAttribute('aria-expanded', 'false'));
            importConfigActiveRolePicker = null;
        };

        const ensureImportConfigRoleMenuPortal = () => {
            let el = document.getElementById('importConfigRoleMenuPortal');
            if (!el) {
                el = document.createElement('div');
                el.id = 'importConfigRoleMenuPortal';
                el.className = 'hidden';
                el.setAttribute('role', 'listbox');
                document.body.appendChild(el);
            }
            return el;
        };

        const positionImportConfigRoleMenu = (btn, menu) => {
            const rect = btn.getBoundingClientRect();
            const menuWidth = Math.max(rect.width, 188);
            let left = rect.left;
            let top = rect.bottom + 6;
            if (left + menuWidth > window.innerWidth - 8) left = window.innerWidth - menuWidth - 8;
            const maxH = Math.min(300, window.innerHeight * 0.55);
            if (top + maxH > window.innerHeight - 8) top = Math.max(8, rect.top - 6 - Math.min(maxH, menu.scrollHeight || 240));
            menu.style.left = left + 'px';
            menu.style.top = top + 'px';
            menu.style.width = menuWidth + 'px';
        };

        const repositionActiveImportConfigRoleMenu = () => {
            const portal = document.getElementById('importConfigRoleMenuPortal');
            if (importConfigActiveRolePicker?.btn && portal && !portal.classList.contains('hidden')) {
                positionImportConfigRoleMenu(importConfigActiveRolePicker.btn, portal);
            }
        };

        const openImportConfigRoleMenu = (picker, btn) => {
            const role = picker.getAttribute('data-role');
            const fieldId = picker.getAttribute('data-schema-field-id');
            const portal = ensureImportConfigRoleMenuPortal();
            portal.innerHTML = SCHEMA_FIELD_ROLES.map(r => {
                const takenElsewhere = !SCHEMA_MULTI_ROLES.has(r.id)
                    && importConfigState.schema?.fields?.some(f => f.id !== fieldId && f.role === r.id);
                return `
                <button type="button" class="import-config-role-option ${role === r.id ? 'selected' : ''} ${takenElsewhere ? 'is-taken' : ''}" data-role="${r.id}" role="option">
                    ${escapeHtml(r.label)}${takenElsewhere ? '<span class="role-taken-hint">· reassigns</span>' : ''}
                </button>
            `;
            }).join('');
            portal.querySelectorAll('.import-config-role-option').forEach(opt => {
                opt.addEventListener('click', (e) => {
                    e.stopPropagation();
                    const newRole = opt.getAttribute('data-role');
                    const label = getSchemaRoleLabel(newRole);
                    if (!SCHEMA_MULTI_ROLES.has(newRole)) {
                        clearDuplicateSchemaRoleFromOthers(newRole, fieldId);
                    }
                    picker.setAttribute('data-role', newRole);
                    btn.querySelector('span').textContent = label;
                    closeAllImportConfigRoleMenus();
                    importConfigState.schema = getSchemaFromConfigUi();
                    syncImportConfigRolePickersFromSchema();
                    refreshImportConfigPreviewOnly();
                    refreshImportConfigDuplicateUi();
                    updateImportConfigIgnoredRowStyles();
                });
            });
            portal.classList.remove('hidden');
            btn.setAttribute('aria-expanded', 'true');
            importConfigActiveRolePicker = { picker, btn };
            positionImportConfigRoleMenu(btn, portal);
        };

        const renderImportConfigRolePicker = (field) => {
            const roleLabel = getSchemaRoleLabel(field.role || 'custom');
            return `
                <div class="import-config-role-picker" data-schema-field-id="${escapeHtml(field.id)}" data-role="${escapeHtml(field.role || 'custom')}">
                    <button type="button" class="import-config-role-btn" aria-expanded="false" aria-haspopup="listbox">
                        <span>${escapeHtml(roleLabel)}</span>
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="6 9 12 15 18 9"/></svg>
                    </button>
                </div>
            `;
        };

        const initImportConfigRolePickers = () => {
            closeAllImportConfigRoleMenus();
            document.querySelectorAll('.import-config-role-picker').forEach(picker => {
                const btn = picker.querySelector('.import-config-role-btn');
                if (!btn) return;
                btn.addEventListener('click', (e) => {
                    e.stopPropagation();
                    const portal = document.getElementById('importConfigRoleMenuPortal');
                    const isOpen = importConfigActiveRolePicker?.picker === picker && portal && !portal.classList.contains('hidden');
                    closeAllImportConfigRoleMenus();
                    if (!isOpen) openImportConfigRoleMenu(picker, btn);
                });
            });

            const fieldsScroll = document.querySelector('.import-config-fields-scroll');
            if (fieldsScroll && !fieldsScroll.dataset.roleScrollBound) {
                fieldsScroll.dataset.roleScrollBound = '1';
                fieldsScroll.addEventListener('scroll', repositionActiveImportConfigRoleMenu);
            }

            if (!window._importConfigRoleDocListener) {
                window._importConfigRoleDocListener = true;
                document.addEventListener('click', closeAllImportConfigRoleMenus);
                window.addEventListener('resize', repositionActiveImportConfigRoleMenu);
                document.getElementById('importConfigBody')?.addEventListener('scroll', repositionActiveImportConfigRoleMenu);
            }
        };

        const refreshImportConfigPreviewOnly = () => {
            const sample = importConfigState.samples[importConfigState.sampleIndex];
            const schema = importConfigState.schema;
            const previewEl = document.getElementById('importConfigPreviewGrid');
            if (!previewEl) return;
            previewEl.innerHTML = renderImportConfigPreviewHtml(sample, schema);
            refreshImportConfigDuplicateUi();
        };

        const renderImportConfigUi = () => {
            const body = document.getElementById('importConfigBody');
            const footer = document.getElementById('importConfigFooter');
            const startBtn = document.getElementById('importConfigStartBtn');
            const resampleBtn = document.getElementById('importConfigResampleBtn');
            if (!body) return;

            if (importConfigState.schema) {
                importConfigState.schema = normalizeImportSchemaFields(importConfigState.schema, { demoteExtras: false }).schema;
            }

            const sample = importConfigState.samples[importConfigState.sampleIndex];
            const schema = importConfigState.schema;
            refreshSchemaFieldExamples(schema, sample);
            const rawText = sample?._rawLine
                ? String(sample._rawLine)
                : JSON.stringify(sample, null, 2);
            const isPatternMode = importConfigState.mode === 'pattern' || importConfigState.mode === 'mid_import';
            const knownPatterns = importConfigState.schemaConfig?.patterns
                ? Object.values(importConfigState.schemaConfig.patterns)
                : [];
            const subtitle = document.getElementById('importConfigSubtitle');

            if (subtitle) {
                subtitle.textContent = isPatternMode
                    ? 'This record uses a different query/field layout. Configure it once — the same layout will import automatically next time.'
                    : 'Verify field mapping, then start import.';
            }
            if (startBtn) {
                startBtn.textContent = isPatternMode ? 'Save pattern & continue' : 'Start import';
            }
            if (resampleBtn) {
                resampleBtn.classList.toggle('hidden', isPatternMode || importConfigState.samples.length <= 1);
            }

            body.innerHTML = `
                ${isPatternMode ? `
                <div class="import-config-notice">
                    <strong>New record pattern detected</strong> — signature <code>${escapeHtml(importConfigState.patternSignature || '')}</code>
                    ${importConfigState.uncoveredKeys?.length ? `<br>Unmapped fields: ${importConfigState.uncoveredKeys.map(k => escapeHtml(k)).join(', ')}` : ''}
                </div>` : ''}
                <div>
                    <div class="import-config-section-title">Structure</div>
                    <div class="import-config-desc">${escapeHtml(schema.recordDescription || schema.recordStructure || 'Database records')}</div>
                </div>
                ${knownPatterns.length && !isPatternMode ? `
                <div>
                    <div class="import-config-section-title">Saved patterns for this database (${knownPatterns.length})</div>
                    <div class="import-config-patterns-list">
                        ${knownPatterns.map(p => `<span class="import-config-pattern-chip">${escapeHtml(p.label || p.signature)}</span>`).join('')}
                    </div>
                </div>` : ''}
                <div>
                    <div class="import-config-section-title">Sample record ${importConfigState.sampleIndex + 1} / ${importConfigState.samples.length}</div>
                    <div class="import-config-raw">${escapeHtml(rawText)}</div>
                </div>
                <div>
                    <div class="import-config-section-title">Field mapping — edit if AI got it wrong</div>
                    <div id="importConfigDuplicateNotice" class="import-config-notice hidden" aria-live="polite"></div>
                    <div class="import-config-fields-scroll">
                    <table class="import-config-fields">
                        <thead><tr><th>Field</th><th>Example</th><th>Maps to</th></tr></thead>
                        <tbody>
                            ${schema.fields.map(f => {
                                const exampleVal = resolveSchemaFieldExample(f, sample);
                                const ignored = (f.role || 'custom') === 'ignore';
                                return `
                                <tr data-field-id="${escapeHtml(f.id)}" class="${ignored ? 'is-ignored-row' : ''}">
                                    <td>${escapeHtml(f.label || f.id)}</td>
                                    <td class="import-config-example-cell">${formatSchemaFieldExampleHtml(exampleVal)}</td>
                                    <td>${renderImportConfigRolePicker(f)}</td>
                                </tr>
                            `;
                            }).join('')}
                        </tbody>
                    </table>
                    </div>
                </div>
                <div>
                    <div class="import-config-section-title">Profile preview</div>
                    <div class="import-config-preview" id="importConfigPreviewGrid">
                        ${renderImportConfigPreviewHtml(sample, schema)}
                    </div>
                </div>
            `;

            initImportConfigRolePickers();
            refreshImportConfigDuplicateUi();
            updateImportConfigIgnoredRowStyles();

            footer?.classList.remove('hidden');
            const title = document.getElementById('importConfigTitle');
            if (title) {
                title.textContent = isPatternMode
                    ? `Configure pattern · ${importConfigState.file?.name || 'database'}`
                    : `Configure import · ${importConfigState.file?.name || 'database'}`;
            }
        };

        const showImportConfigOverlay = (show) => {
            const el = document.getElementById('importConfigOverlay');
            if (!el) return;
            el.classList.toggle('hidden', !show);
            el.setAttribute('aria-hidden', show ? 'false' : 'true');
        };

        window.closeImportConfigurator = () => {
            const wasMidImport = importConfigState.mode === 'mid_import' || importConfigState.mode === 'pattern';
            stopImportConfigProgressSimulation();
            closeAllImportConfigRoleMenus();
            showImportConfigOverlay(false);

            if (wasMidImport && (importState.phase === 'awaiting_pattern_config' || importState.phase === 'awaiting_config')) {
                try {
                    importConfigState.schema = getSchemaForImportConfigConfirm();
                } catch (e) { /* keep existing schema */ }
                saveAnalysisJob();
                saveImportJob();
                updateImportUi();
                return;
            }

            if (importState.phase === 'awaiting_config') {
                if (importConfigState.schema) {
                    importConfigState.schema = getSchemaFromConfigUi();
                }
                saveAnalysisJob();
                updateImportUi();
                return;
            }

            importConfigState = { file: null, detected: null, schema: null, samples: [], sampleIndex: 0, mode: 'initial', patternSignature: null, schemaConfig: null };
            if (!wasMidImport && importState.phase === 'awaiting_analysis_file') {
                importState.phase = 'idle';
                lastAnalysisStatusLabel = '';
                clearAnalysisJob();
                setImportBarVisible(false);
                document.getElementById('importBar')?.classList.remove('analyzing', 'analysis-done', 'awaiting_file');
                updateImportUi();
            }
        };

        window.importConfigPickAnotherSample = () => {
            if (importConfigState.samples.length <= 1 || importConfigState.mode !== 'initial') return;
            importConfigState.schema = getSchemaFromConfigUi();
            importConfigState.sampleIndex = (importConfigState.sampleIndex + 1) % importConfigState.samples.length;
            renderImportConfigUi();
        };

        const getSchemaForImportConfigConfirm = () => {
            const overlayOpen = !document.getElementById('importConfigOverlay')?.classList.contains('hidden');
            if (overlayOpen) return getSchemaFromConfigUi();
            if (!importConfigState.schema?.fields?.length) {
                throw new Error('No field mapping available.');
            }
            return normalizeImportSchemaFields(JSON.parse(JSON.stringify(importConfigState.schema)), { demoteExtras: true }).schema;
        };

        window.confirmImportConfiguration = async () => {
            const startBtn = document.getElementById('importConfigStartBtn');
            if (startBtn?.disabled) return;
            try {
                if (startBtn) {
                    startBtn.disabled = true;
                    startBtn.textContent = 'Starting…';
                }
                const schema = getSchemaForImportConfigConfirm();
                const remainingConflicts = collectSchemaMappingConflicts(schema);
                if (remainingConflicts.length) {
                    const fixed = normalizeImportSchemaFields(schema, { demoteExtras: true });
                    Object.assign(schema, fixed.schema);
                    if (fixed.fixed > 0) {
                        importConfigState.schema = schema;
                    }
                }
                const detected = importConfigState.detected;
                let file = importConfigState.file || importState.sessionFile;
                if (!file) file = await resolveImportConfigFile();
                if (!file) {
                    alert(`Select the same database file (${importState.fileName || 'original file'}) to start import.`);
                    document.getElementById('importFileInput')?.click();
                    if (startBtn) {
                        startBtn.disabled = false;
                        startBtn.textContent = importConfigState.mode === 'mid_import' ? 'Save pattern & continue' : 'Start import';
                    }
                    return;
                }
                importConfigState.file = file;
                importState.sessionFile = file;

                if (importConfigState.mode === 'mid_import' || importConfigState.mode === 'pattern') {
                    const sig = importConfigState.patternSignature || computeRecordSignature(importConfigState.samples[0]);
                    if (!importState.schemaConfig) {
                        importState.schemaConfig = createEmptySchemaConfig(importState.schemaMapping || schema);
                    }
                    const patternSchema = schemaIsAllIgnored(schema) ? makeSkipLineSchema() : schema;
                    registerPatternSchema(
                        importState.schemaConfig,
                        sig,
                        patternSchema,
                        importConfigState.samples[0],
                        schemaIsAllIgnored(schema) ? 'Skip line (ignored fields)' : describeRecordSignature(importConfigState.samples[0])
                    );
                    if (schemaIsAllIgnored(schema) && importState.schemaConfig.patterns?.[sig]) {
                        importState.schemaConfig.patterns[sig].skip = true;
                    }
                    savePersistedSchemaConfig(file, importState.schemaConfig);
                    importState.schemaMapping = importState.schemaConfig.defaultSchema;
                    importState.patternGate = { signature: sig, resolved: true };
                    importConfigState = { file: null, detected: null, schema: null, samples: [], sampleIndex: 0, mode: 'initial', patternSignature: null, schemaConfig: null };
                    await resumeImportAfterPatternSave(file, importState.schemaConfig);
                    return;
                }

                const persisted = loadPersistedSchemaConfig(file);
                const schemaConfig = persisted?.patterns
                    ? { defaultSchema: schema, patterns: { ...persisted.patterns } }
                    : createEmptySchemaConfig(schema);

                for (const sample of importConfigState.samples) {
                    const sig = computeRecordSignature(sample);
                    if (schemaConfig.patterns?.[sig]) continue;
                    registerPatternSchema(schemaConfig, sig, schema, sample, describeRecordSignature(sample));
                }
                savePersistedSchemaConfig(file, schemaConfig);

                importState.pendingImportSamples = importConfigState.samples?.slice() || null;
                closeImportConfigModal();
                await clearAnalysisJob();
                lastAnalysisStatusLabel = '';
                importState.phase = 'extracting';
                importState.analysisProgress = 0;
                document.getElementById('importBar')?.classList.remove('analysis-done', 'analyzing', 'awaiting_file');
                document.getElementById('importBarCenter')?.classList.remove('is-analysis');
                document.getElementById('importAnalysisSpinner')?.classList.add('hidden');
                document.getElementById('importConfigureBtn')?.classList.add('hidden');
                setImportStatusMessage('Preparing import…', { active: true });
                setImportBarVisible(true);
                updateImportUi();
                await yieldToMainThread();

                importConfigState = { file: null, detected: null, schema: null, samples: [], sampleIndex: 0, mode: 'initial', patternSignature: null, schemaConfig: null };

                await runDatabaseImport(file, null, { schemaMapping: schema, schemaConfig, detected });
                importState.pendingImportSamples = null;
            } catch (err) {
                console.error('Start import failed:', err);
                alert(err?.message || 'Could not start import.');
                if (startBtn) {
                    startBtn.disabled = false;
                    startBtn.textContent = importConfigState.mode === 'mid_import' ? 'Save pattern & continue' : 'Start import';
                }
            }
        };

        const getImportAnalysisSignal = () => {
            const ctrl = importState.analysisAbortController;
            if (!ctrl) return AbortSignal.timeout(120000);
            if (typeof AbortSignal.any === 'function') {
                return AbortSignal.any([ctrl.signal, AbortSignal.timeout(120000)]);
            }
            return ctrl.signal;
        };

        const openImportConfiguratorForPattern = async (row, signature, file, schemaConfig, meta = {}) => {
            importConfigState = {
                file,
                detected: importState.importDetected,
                schema: null,
                samples: [row],
                sampleIndex: 0,
                mode: 'mid_import',
                patternSignature: signature,
                schemaConfig,
                uncoveredKeys: meta.uncovered || []
            };
            importState.linkedAnalysisImportJobId = importState.jobId || null;

            if (isImportMetadataLine(row)) {
                registerSkipPattern(schemaConfig, signature, row, 'Header / metadata line');
                savePersistedSchemaConfig(file, schemaConfig);
                importState.schemaConfig = schemaConfig;
                importState.patternGate = { signature, resolved: true };
                importState.paused = false;
                return;
            }

            const detected = importConfigState.detected || importState.importDetected || await detectDatabaseFormat(file);
            importConfigState.detected = detected;
            importConfigState.schema = normalizeImportSchemaFields(
                buildHeuristicSchema([row], detected),
                { demoteExtras: true }
            ).schema;

            importState.phase = 'awaiting_pattern_config';
            importState.analysisProgress = 100;
            importState.analysisLabel = 'New pattern — set field roles, or set all to Ignore to skip these lines';
            importState.paused = true;
            stopImportConfigProgressSimulation();
            document.getElementById('importBar')?.classList.remove('analyzing');
            document.getElementById('importBar')?.classList.add('pattern-needed');
            showImportConfigOverlay(true);
            renderImportConfigUi();
            updateImportUi();
            await saveAnalysisJob();
        };

        const openImportConfigurator = async (file) => {
            const cfg = getDocsAiConfig();
            if (cfg.provider !== 'local' && !cfg.apiKey) {
                alert('Configure an API key in AI settings before importing.');
                return;
            }
            if (cfg.provider === 'local') {
                const ollamaUp = await checkOllamaAvailable();
                if (!ollamaUp) {
                    alert('Ollama is not running. Start Ollama on localhost:11434 or switch to an API model.');
                    return;
                }
            }

            importConfigState = { file, detected: null, schema: null, samples: [], sampleIndex: 0, mode: 'initial', patternSignature: null, schemaConfig: null };
            showImportConfigOverlay(false);
            await beginHeaderImportAnalysis(file, 'Preparing analysis…');
            await runImportAnalysisPipeline(file);
        };

        const resumeAnalysisWithFile = async (file) => {
            const job = loadAnalysisJob();
            if (!job || !filesMatchAnalysisJob(file, job)) return false;
            importConfigState.file = file;
            importState.sessionFile = file;
            importState.analysisJobId = job.id;
            importState.fileName = job.fileName;
            importState.fileSize = job.fileSize;
            importState.fileLastModified = job.fileLastModified || file.lastModified;
            importState.analysisStoredInIdb = !!job.storedInIdb;
            importState.analysisFileReuseImportId = job.reuseImportFileId || null;
            importState.linkedAnalysisImportJobId = job.linkedImportJobId || null;
            importState.analysisResumeStage = job.resumeStage || 'start';
            importConfigState.detected = job.config?.detected || null;
            importConfigState.schema = job.config?.schema || null;
            importConfigState.samples = job.config?.samples || [];
            importConfigState.sampleIndex = job.config?.sampleIndex || 0;
            importConfigState.mode = job.config?.mode || 'initial';
            importConfigState.patternSignature = job.config?.patternSignature || null;
            importConfigState.schemaConfig = job.config?.schemaConfig || null;
            importConfigState.uncoveredKeys = job.config?.uncoveredKeys || [];
            importState.analysisProgress = job.analysisProgress ?? 0;
            importState.analysisLabel = job.analysisLabel || 'Resuming analysis…';
            lastAnalysisStatusLabel = importState.analysisLabel;

            if (job.phase === 'awaiting_config' && job.config?.schema) {
                importState.phase = 'awaiting_config';
                setImportBarVisible(true);
                updateImportUi();
                await saveAnalysisJob();
                return true;
            }

            importState.phase = 'analyzing';
            importState.analysisAbortController = new AbortController();
            setImportBarVisible(true);
            updateImportUi();
            await runImportAnalysisPipeline(file, { isPattern: job.config?.mode === 'mid_import', resume: true });
            return true;
        };

        const processSchemaMappedBatch = async (batch, file, matchIndex, schemaConfig) => {
            const records = [];
            const rows = batch.rows?.length ? batch.rows : (batch.rawRecords || []);
            const config = schemaConfig || importState.schemaConfig || { defaultSchema: importState.schemaMapping, patterns: {} };

            for (let i = 0; i < rows.length; ) {
                if (importState.stopped || importState.phase === 'idle') break;
                const row = rows[i];
                try {
                const signature = computeRecordSignature(row);

                if (!config.patterns?.[signature]) {
                    const needsConfig = recordNeedsPatternConfig(row, config);
                    if (needsConfig) {
                        importState.paused = true;
                        importState.phase = 'awaiting_pattern_config';
                        importState.patternGate = {
                            signature,
                            batchIndex: batch.batchIndex,
                            rowIndexInBatch: i,
                            resolved: false
                        };
                        saveImportJob();
                        updateImportUi();
                        await openImportConfiguratorForPattern(row, signature, file, config, { uncovered: needsConfig.uncovered });
                        await waitWhilePaused();
                        if (importState.stopped || importState.phase === 'idle') break;
                        if (!config.patterns?.[signature]) {
                            i++;
                            continue;
                        }
                        importState.patternGate = { signature, resolved: true };
                        importState.phase = 'extracting';
                    } else {
                        registerPatternSchema(config, signature, config.defaultSchema, row, describeRecordSignature(row));
                        savePersistedSchemaConfig(file, config);
                    }
                }

                const resolved = resolveSchemaForRecord(row, config);
                const patternEntry = config.patterns?.[resolved.signature];
                if (patternEntry?.skip || schemaIsAllIgnored(resolved.schema) || resolved.schema?.recordStructure === 'skip') {
                    i++;
                    continue;
                }
                if (resolved.fromPattern && patternEntry) {
                    patternEntry.useCount = (patternEntry.useCount || 0) + 1;
                }
                const rec = applySchemaMapping(row, resolved.schema, file, batch);
                if (rec) records.push(rec);
                i++;
                } catch (rowErr) {
                    console.warn('Schema row skipped', rowErr);
                    i++;
                }
            }

            importState.schemaConfig = config;
            if (importState.pipelineMeta) importState.pipelineMeta.schemaConfig = config;
            if (records.length) processImportRecords(records, matchIndex);
        };

        const loadJsonRecordsFromFile = async (file) => {
            if (file.size <= 80 * 1024 * 1024) {
                const text = await file.text();
                return parseJsonRecordsFromText(text);
            }
            const rows = [];
            const chunkSize = 4 * 1024 * 1024;
            let offset = 0;
            let partial = '';
            while (offset < file.size) {
                const end = Math.min(offset + chunkSize, file.size);
                const slice = await file.slice(offset, end).text();
                offset = end;
                partial += slice;
                const lines = partial.split(/\r?\n/);
                partial = offset < file.size ? (lines.pop() || '') : '';
                for (const line of lines) {
                    const l = line.trim();
                    if (!l) continue;
                    try {
                        const obj = JSON.parse(l);
                        if (obj && typeof obj === 'object') rows.push(obj);
                    } catch (e) { /* skip */ }
                }
            }
            if (partial.trim()) {
                try {
                    const obj = JSON.parse(partial.trim());
                    if (obj && typeof obj === 'object') rows.push(obj);
                } catch (e) { /* skip */ }
            }
            return rows;
        };

        const loadTextLineRecordsFromFile = async (file) => {
            const rows = [];
            const chunkSize = 4 * 1024 * 1024;
            let offset = 0;
            let partial = '';
            while (offset < file.size) {
                const end = Math.min(offset + chunkSize, file.size);
                const slice = await file.slice(offset, end).text();
                offset = end;
                partial += slice;
                const lines = partial.split(/\r?\n/);
                partial = offset < file.size ? (lines.pop() || '') : '';
                for (const line of lines) {
                    const l = line.trim();
                    if (l.length > 3) rows.push({ _rawLine: l });
                }
            }
            const tail = partial.trim();
            if (tail.length > 3) rows.push({ _rawLine: tail });
            return rows;
        };

        const collectSchemaMappedLines = async (file, state, maxRows) => {
            const rows = [];
            const chunkSize = 512 * 1024;
            let skip = state.skipRows || 0;
            while (rows.length < maxRows && (state.fileBytePos < file.size || state.partial)) {
                if (state.fileBytePos < file.size) {
                    const end = Math.min(state.fileBytePos + chunkSize, file.size);
                    let slice;
                    try { slice = await file.slice(state.fileBytePos, end).text(); }
                    catch (e) {
                        const buf = await file.slice(state.fileBytePos, end).arrayBuffer();
                        slice = new TextDecoder('utf-8', { fatal: false }).decode(buf);
                    }
                    state.fileBytePos = end;
                    state.partial += slice;
                }
                const lines = state.partial.split(/\r?\n/);
                if (state.fileBytePos < file.size) {
                    state.partial = lines.pop() || '';
                } else {
                    state.partial = '';
                }
                for (const line of lines) {
                    const l = line.trim();
                    if (l.length <= 3) continue;
                    if (skip > 0) { skip--; continue; }
                    rows.push({ _rawLine: l });
                    if (rows.length >= maxRows) break;
                }
            }
            if (rows.length < maxRows && state.fileBytePos >= file.size && state.partial) {
                const l = state.partial.trim();
                state.partial = '';
                if (l.length > 3) {
                    if (skip > 0) skip--;
                    else rows.push({ _rawLine: l });
                }
            }
            state.skipRows = skip;
            if (state.fileBytePos >= file.size && !state.partial) state.done = true;
            return rows;
        };

        const buildStreamingSchemaMappedPipeline = (file, schema, resumeMeta = null) => {
            const estRows = Math.max(1000, Math.floor(file.size / 80));
            const batchSize = resumeMeta?.batchSize || getStructuredBatchSize(estRows, true);
            const streamState = resumeMeta?.schemaStreamState || (importState.schemaMapping ? null : resumeMeta?.textStreamState);
            let rowOffset = resumeMeta?.rowOffset || streamState?.rowsDone || 0;
            let fileBytePos = streamState?.fileBytePos ?? 0;
            const rowsImported = importState.recordsFound || importState.recordsCreated || importState.recordsMerged || 0;
            if (file.size > 0 && fileBytePos >= file.size && rowsImported === 0 && rowOffset === 0) {
                fileBytePos = 0;
                rowOffset = 0;
            }
            const state = {
                fileBytePos,
                partial: streamState?.partial || '',
                batchNum: streamState?.batchNum || 0,
                rowsDone: rowOffset,
                skipRows: rowOffset,
                done: false
            };
            const label = 'Schema-mapped database';
            const pipeline = {
                format: 'schema',
                formatLabel: label,
                importMode: 'schema',
                streaming: true,
                totalBatches: Math.max(1, Math.ceil(estRows / batchSize)),
                batchSize,
                rowsTotal: estRows,
                directMap: true,
                schema,
                pipelineMeta: {
                    schema,
                    schemaConfig: resumeMeta?.schemaConfig || importState.schemaConfig,
                    schemaStreamState: { ...state },
                    totalRows: estRows,
                    batchSize,
                    rowOffset,
                    directMap: true
                },
                getBatch: async () => {
                    if (state.done && !state.partial) return null;
                    const rows = await collectSchemaMappedLines(file, state, batchSize);
                    if (!rows.length) {
                        state.done = true;
                        return null;
                    }
                    state.rowsDone += rows.length;
                    state.skipRows = 0;
                    const batchIndex = state.batchNum++;
                    pipeline.pipelineMeta.schemaStreamState = {
                        fileBytePos: state.fileBytePos,
                        partial: state.partial,
                        batchNum: state.batchNum,
                        rowsDone: state.rowsDone
                    };
                    pipeline.rowsTotal = Math.max(pipeline.rowsTotal, state.rowsDone);
                    pipeline.pipelineMeta.totalRows = pipeline.rowsTotal;
                    return {
                        format: 'schema',
                        formatLabel: label,
                        table: file.name,
                        columns: [],
                        rows,
                        batchIndex,
                        directMap: true
                    };
                },
                close: () => {}
            };
            return pipeline;
        };

        const buildStreamingDelimitedSchemaPipeline = (file, schema, detected, resumeMeta = null) => {
            const base = buildStreamingDelimitedPipeline(file, detected, resumeMeta);
            const origGetBatch = base.getBatch.bind(base);
            return {
                ...base,
                format: 'schema',
                formatLabel: 'Schema-mapped database',
                importMode: 'schema',
                schema,
                directMap: true,
                pipelineMeta: {
                    ...base.pipelineMeta,
                    schema,
                    schemaConfig: resumeMeta?.schemaConfig || importState.schemaConfig,
                    directMap: true
                },
                getBatch: async () => {
                    const batch = await origGetBatch();
                    if (!batch) return null;
                    return {
                        ...batch,
                        format: 'schema',
                        formatLabel: 'Schema-mapped database',
                        directMap: true
                    };
                }
            };
        };

        const buildSchemaMappedPipeline = async (file, schema, resumeMeta = null) => {
            const detected = importConfigState.detected || importState.importDetected || null;
            const sampleHint = importState.pendingImportSamples || importConfigState.samples || [];
            const usesRawLines = schema.recordStructure === 'delimited_row' || sampleHint.some(r => r?._rawLine);
            const hasColumnFields = schema?.fields?.some(f => f.source === 'column');

            if (file.size > 256 * 1024 && (usesRawLines || hasColumnFields) && !resumeMeta?.allRows) {
                if (hasColumnFields && (detected?.delim || detected?.format === 'csv' || detected?.format === 'tsv')) {
                    return buildStreamingDelimitedSchemaPipeline(file, schema, detected, resumeMeta);
                }
                if (usesRawLines) {
                    return buildStreamingSchemaMappedPipeline(file, schema, resumeMeta);
                }
            }
            let allRows = resumeMeta?.allRows;
            if (!allRows?.length && usesRawLines && file.size <= 256 * 1024) {
                allRows = await loadTextLineRecordsFromFile(file);
            }
            if (!allRows?.length && importState.pendingImportSamples?.length) {
                allRows = importState.pendingImportSamples.slice();
            }
            if (!allRows?.length && importConfigState.samples?.length) {
                allRows = importConfigState.samples.slice();
            }
            if (!allRows?.length) allRows = await loadJsonRecordsFromFile(file);
            if (!allRows.length) {
                const detected = importConfigState.detected || importState.importDetected || await detectDatabaseFormat(file);
                allRows = await loadTextLineRecordsFromFile(file);
                if (!allRows.length && schema.recordStructure === 'delimited_row') {
                    const delim = detected.delim || ',';
                    const parsed = await parseCsvRowsFromFile(file, delim);
                    allRows = parsed.rows;
                }
            }
            if (!allRows.length) throw new Error('No records found for schema-mapped import.');
            const batchSize = getStructuredBatchSize(allRows.length, true);
            const startIdx = resumeMeta?.rowOffset || 0;
            const label = 'Schema-mapped database';
            return {
                format: 'schema',
                formatLabel: label,
                importMode: 'schema',
                totalBatches: Math.ceil((allRows.length - startIdx) / batchSize),
                batchSize,
                rowsTotal: allRows.length,
                directMap: true,
                schema,
                allRows,
                rowOffset: startIdx,
                pipelineMeta: {
                    schema: schema,
                    schemaConfig: resumeMeta?.schemaConfig || importState.schemaConfig,
                    totalRows: allRows.length,
                    batchSize,
                    rowOffset: startIdx,
                    allRowsCached: true
                },
                getBatch: (batchIndex) => {
                    const start = startIdx + batchIndex * batchSize;
                    const slice = allRows.slice(start, start + batchSize);
                    if (!slice.length) return null;
                    return { format: 'schema', formatLabel: label, table: file.name, columns: [], rows: slice, batchIndex, directMap: true };
                },
                close: () => {}
            };
        };

        const handleImportFileSelected = async (file) => {
            importState.sessionFile = file;
            const analysisJob = loadAnalysisJob();
            if (analysisJob && filesMatchAnalysisJob(file, analysisJob)
                && ['analyzing', 'awaiting_analysis_file', 'awaiting_config'].includes(analysisJob.phase)) {
                await resumeAnalysisWithFile(file);
                return;
            }
            const pending = loadImportJob();
            if (pending && !pending.stopped && pending.phase !== 'done' &&
                (pending.phase === 'awaiting_file' || pending.phase === 'paused' || pending.phase === 'error' || pending.phase === 'extracting' || pending.phase === 'awaiting_pattern_config')) {
                if (filesMatchJob(file, pending)) {
                    await resumeImportWithFile(file, pending);
                    return;
                }
                if (confirm(`A saved import for "${pending.fileName}" exists. Start a new import with "${file.name}"? This will cancel the saved job.`)) {
                    await clearImportJob();
                } else {
                    return;
                }
            }
            setImportStatusMessage(`Preparing analysis for ${file.name}…`, { active: true });
            setImportBarVisible(true);
            updateImportUi();
            await openImportConfigurator(file);
        };

        document.getElementById('importFileInput')?.addEventListener('change', async (e) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            if (!file) return;
            const pending = loadImportJob();
            if (pending && !pending.stopped && pending.phase !== 'done'
                && filesMatchJob(file, pending)
                && ['awaiting_file', 'paused', 'error', 'extracting', 'awaiting_pattern_config'].includes(pending.phase)) {
                setImportStatusMessage(`Recognized ${file.name} — resuming import…`, { active: true });
                setImportBarVisible(true);
                updateImportUi();
                await yieldToMainThread();
            }
            await handleImportFileSelected(file);
        });

        window.addEventListener('pagehide', () => {
            persistImportOnPageLeave();
        });

        // DOM Elements
        const dossierGrid = document.getElementById('dossierGrid');
        const dossierDetail = document.getElementById('dossierDetail');
        const dossierForm = document.getElementById('dossierForm');
        const globalSearchInput = document.getElementById('globalSearchInput');

        // Views switcher
        const setGridControlsVisible = (visible) => {
            document.getElementById('docsControls').style.display = visible ? '' : 'none';
        };

        // Docs in-page navigation (grid → detail → form)
        let docsView = 'grid';

        const getDocsView = () => docsView;

        const updateDocsBackButton = () => {
            const backBtn = document.getElementById('docsBackBtn');
            const homeBtn = document.getElementById('docsHomeBtn');
            const view = getDocsView();
            let title = 'Back to Main IDE';
            if (view === 'form') {
                title = activeDossierId ? 'Back to dossier' : 'Back to archive';
            } else if (view === 'detail') {
                title = 'Back to archive';
            }
            if (backBtn) backBtn.title = title;
            if (homeBtn) homeBtn.title = title;
        };

        const handleDocsBack = () => {
            if (docsView === 'form') {
                cancelForm();
                return;
            }
            if (docsView === 'detail') {
                showGrid();
                return;
            }
            persistImportOnPageLeave();
            if (window.DeusNav) DeusNav.goBack('/');
            else window.location.href = '/';
        };
        window.handleDocsBack = handleDocsBack;

        const paintArchiveGrid = async (hashId = null) => {
            if (archiveGridPainted) {
                scheduleRenderGrid();
                return;
            }
            archiveGridPainted = true;
            if (hashId) {
                const doc = await fetchProfileById(hashId);
                if (doc) {
                    showDetail(hashId);
                    return;
                }
            }
            showGrid();
        };

        const showGrid = () => {
            docsView = 'grid';
            activeDossierId = null;
            dossierGrid.style.display = 'grid';
            dossierDetail.style.display = 'none';
            dossierForm.style.display = 'none';
            setGridControlsVisible(true);
            setDocsHash('grid');
            renderFilterBar();
            renderGrid();
            updateDocsBackButton();
        };

        const setDocsHash = (mode, id) => {
            const next = mode === 'detail' && id ? `#d/${encodeURIComponent(id)}` : '';
            if (location.hash !== next) {
                history.replaceState(null, '', location.pathname + location.search + next);
            }
        };

        const parseDocsHash = () => {
            const m = location.hash.match(/^#d\/(.+)$/);
            return m ? decodeURIComponent(m[1]) : null;
        };

        const goToGridPage = (page) => {
            gridPage = Math.max(1, page);
            scheduleRenderGrid({ force: true });
            if (dossierGrid) dossierGrid.scrollTop = 0;
        };
        window.goToGridPage = goToGridPage;

        const renderPortrait = (host, doc) => {
            host.innerHTML = '';
            if (doc.profileImage) {
                const img = document.createElement('img');
                img.className = 'blueprint-img';
                img.src = doc.profileImage;
                img.alt = doc.name;
                host.appendChild(img);
            } else {
                const wrap = document.createElement('div');
                wrap.className = 'blueprint-svg-wrap';
                wrap.innerHTML = getBlueprintSvg(doc.type || 'person');
                host.appendChild(wrap);
            }
        };

        const renderTermLine = (key, val) => {
            if (val === undefined || val === null || val === '' || val === '-') return '';
            return `<div class="sys-line"><span class="sys-key">${escapeHtml(key)}</span><span class="sys-sep">=</span><span class="sys-val">${escapeHtml(String(val))}</span></div>`;
        };

        const renderTermLines = (items) => {
            const html = items.map(i => renderTermLine(i.label, i.value)).filter(Boolean).join('');
            return html || '<span class="sys-empty">// no data loaded</span>';
        };

        const SYS_CHEVRON = '<svg class="sys-chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"/></svg>';

        const renderTerminalBlock = (filename, title, bodyHtml, expanded = true) => {
            const collapsed = expanded ? '' : ' collapsed';
            const aria = expanded ? 'true' : 'false';
            return `<section class="sys-block${collapsed}">
                <button type="button" class="sys-block-header" aria-expanded="${aria}">
                    <span class="sys-prompt">$</span>
                    <span class="sys-block-name">${escapeHtml(title)}</span>
                    <span class="sys-block-file">${escapeHtml(filename)}</span>
                    ${SYS_CHEVRON}
                </button>
                <div class="sys-block-body">${bodyHtml}</div>
            </section>`;
        };

        const renderTermTextBlock = (filename, title, text, expanded = false) => {
            if (!text || !String(text).trim()) return '';
            return renderTerminalBlock(filename, title, `<pre class="sys-term-text">${escapeHtml(text)}</pre>`, expanded);
        };

        const initDetailTerminalBlocks = () => {
            document.querySelectorAll('#dossierDetail .sys-block-header').forEach(btn => {
                if (btn.dataset.sysBound) return;
                btn.dataset.sysBound = '1';
                btn.addEventListener('click', () => {
                    const block = btn.closest('.sys-block');
                    const willExpand = block.classList.contains('collapsed');
                    block.classList.toggle('collapsed');
                    btn.setAttribute('aria-expanded', willExpand ? 'true' : 'false');
                });
            });
        };

        const expandAllDetailBlocks = () => {
            document.querySelectorAll('#dossierDetail .sys-block').forEach(block => {
                block.classList.remove('collapsed');
                const btn = block.querySelector('.sys-block-header');
                if (btn) btn.setAttribute('aria-expanded', 'true');
            });
        };
        window.expandAllDetailBlocks = expandAllDetailBlocks;

        const collapseAllDetailBlocks = () => {
            document.querySelectorAll('#dossierDetail .sys-block').forEach(block => {
                block.classList.add('collapsed');
                const btn = block.querySelector('.sys-block-header');
                if (btn) btn.setAttribute('aria-expanded', 'false');
            });
        };
        window.collapseAllDetailBlocks = collapseAllDetailBlocks;

        const slugifyRecord = (doc) => {
            const base = (doc.codename || doc.name || doc.id || 'record').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
            return base || 'record';
        };

        const renderInfoSection = (filename, title, items, expanded = false) => {
            const filtered = items.filter(i => i.value && i.value !== '-');
            if (!filtered.length) return '';
            return renderTerminalBlock(filename, title, `<div class="sys-term-body">${renderTermLines(filtered)}</div>`, expanded);
        };

        const showDetail = async (id) => {
            const doc = await fetchProfileById(id);
            if (!doc) return;

            docsView = 'detail';
            activeDossierId = id;
            dossierGrid.style.display = 'none';
            dossierDetail.style.display = 'flex';
            dossierForm.style.display = 'none';
            setGridControlsVisible(false);
            setDocsHash('detail', id);
            const paginationEl = document.getElementById('docsPagination');
            if (paginationEl) paginationEl.classList.add('hidden');

            const typeLabel = TYPE_LABELS[doc.type] || 'Person';
            const slug = slugifyRecord(doc);
            const statusText = doc.status || (doc.profileImage ? 'IDENTIFIED' : 'UNRESOLVED');

            document.getElementById('detailWindowTitle').textContent = `subject://${slug}`;
            document.getElementById('detailWindowStatus').textContent = statusText.split('·')[0].trim().toUpperCase().slice(0, 12);
            document.getElementById('detailSlug').textContent = slug;
            document.getElementById('detailBlueprintLabel').textContent = `${typeLabel.toUpperCase()} BLUEPRINT`;
            document.getElementById('detailBlueprintStatus').textContent = statusText;
            renderPortrait(document.getElementById('detailPortraitHost'), doc);
            applyPersonPortraitCaption(
                doc,
                document.getElementById('detailPortraitName'),
                document.getElementById('detailPortraitGender'),
                document.getElementById('detailPortraitCaption')
            );

            document.getElementById('detailName').textContent = doc.name;
            const detailOcc = document.getElementById('detailOccupation');
            if (detailOcc) {
                if (doc.type === 'person') {
                    const parts = [doc.codename, doc.occupation, assembleNaturalLocation(doc) || doc.location].filter(Boolean);
                    detailOcc.textContent = parts.length ? parts.join(' · ') : (getPersonPreviewSubtitle(doc) || 'person profile');
                } else {
                    detailOcc.textContent = [doc.codename, doc.occupation].filter(Boolean).join(' · ') || 'classified dossier';
                }
            }

            const personAge = doc.type === 'person' ? getPersonAge(doc) : null;
            document.getElementById('detailPreviewMeta').innerHTML = [
                { label: 'ref', value: doc.id },
                { label: 'type', value: typeLabel },
                { label: 'status', value: statusText },
                ...(doc.type === 'person' ? [
                    { label: 'gender', value: getPersonGender(doc) || null },
                    { label: 'age', value: personAge != null ? `${personAge} years` : null }
                ] : []),
                { label: 'source', value: doc.dbSource ? `${doc.dbSource.table || doc.dbSource.fileName || 'database'}` : null },
                { label: 'tags', value: parseTags(doc.tags).join(', ') || null }
            ].map(i => renderTermLine(i.label, i.value)).filter(Boolean).join('') || '<span class="sys-empty">// awaiting metadata</span>';

            const tagsEl = document.getElementById('detailTags');
            tagsEl.innerHTML = '';
            parseTags(doc.tags).forEach(t => {
                const span = document.createElement('span');
                span.className = 'detail-tag';
                span.textContent = t;
                tagsEl.appendChild(span);
            });

            const schema = getPersonaSchema(doc.type || 'person');

            document.getElementById('detailLeftSpecsTitle').textContent = schema.profile.leftTitle;
            document.getElementById('detailLeftSpecsGrid').innerHTML = renderTermLines(getProfileDetailItems(doc, schema));

            const cap = schema.capabilities;
            const dynamic = document.getElementById('detailDynamic');
            dynamic.innerHTML =
                renderInfoSection(schema.origin.file, schema.origin.heading, getOriginDetailItems(doc, schema), true) +
                renderTermTextBlock(cap.capabilitiesFile, cap.capabilities.label, doc.capabilities, false) +
                renderInfoSection(cap.infraFile, cap.infraHeading, [
                    { label: cap.affiliations.label, value: doc.affiliations },
                    { label: cap.techStack.label, value: doc.techStack }
                ], false) +
                renderTermTextBlock(cap.missionFile, cap.mission.label, doc.mission, false) +
                renderTerminalBlock('overview.md', schema.media.bioLabel, `<pre class="sys-term-text">${escapeHtml(doc.bio || 'No record file loaded.')}</pre>`, true) +
                renderTermTextBlock(cap.intelligenceFile, cap.intelligence.label, doc.intelligence, false) +
                renderDetailDbSource(doc) +
                renderDetailCustomFields(doc.customFields) +
                renderDetailLinks(doc.links) +
                renderDetailVideos(doc.videos) +
                renderDetailFiles(doc.files) +
                renderTerminalBlock('gallery.img', 'Photo Gallery', `<div class="gallery-grid" id="detailGallery"></div>`, false);

            const gal = document.getElementById('detailGallery');
            if (doc.gallery && doc.gallery.length > 0) {
                doc.gallery.forEach(img => {
                    const item = document.createElement('div');
                    item.className = 'gallery-item';
                    item.style.backgroundImage = `url(${img})`;
                    gal.appendChild(item);
                });
            } else {
                gal.innerHTML = '<span class="sys-empty">// no images attached</span>';
            }

            initDetailTerminalBlocks();
            updateDocsBackButton();
        };

        const FORM_TYPE_CHIP_OPTIONS = [
            { id: 'person', label: 'Person', abbr: 'P', desc: 'Human subject profile' },
            { id: 'business', label: 'Business', abbr: 'B', desc: 'Company or entity' },
            { id: 'ai', label: 'AI / Agent', abbr: 'AI', desc: 'Digital agent or system' },
            { id: 'organization', label: 'Organization', abbr: 'O', desc: 'Group or institution' },
            { id: 'project', label: 'Project', abbr: 'PR', desc: 'Product or initiative' }
        ];

        const FORM_TAG_SUGGESTIONS = ['AI', 'Platform', 'Website', 'Classified', 'Example', 'Agent'];

        const renderFormTypeChips = () => {
            const host = document.getElementById('formTypeChips');
            if (!host || host.dataset.ready) return;
            host.innerHTML = '';
            FORM_TYPE_CHIP_OPTIONS.forEach(opt => {
                const btn = document.createElement('button');
                btn.type = 'button';
                btn.className = 'form-type-chip';
                btn.dataset.type = opt.id;
                btn.title = opt.desc;
                btn.setAttribute('aria-label', `${opt.label}: ${opt.desc}`);
                btn.innerHTML = `<span class="form-type-chip-icon">${getPersonaClassIconSvg(opt.id)}</span><span class="form-type-chip-text"><strong>${opt.label}</strong><span>${opt.desc}</span></span>`;
                btn.onclick = () => setFormType(opt.id);
                host.appendChild(btn);
            });
            host.dataset.ready = '1';
        };

        const renderFormTagExamples = () => {
            const host = document.getElementById('formTagExamples');
            if (!host || host.dataset.ready) return;
            FORM_TAG_SUGGESTIONS.forEach(tag => {
                const chip = document.createElement('button');
                chip.type = 'button';
                chip.className = 'form-tag-example';
                chip.textContent = tag;
                chip.onclick = () => {
                    const input = document.getElementById('formTags');
                    const current = parseTags(input.value);
                    if (!current.some(t => t.toLowerCase() === tag.toLowerCase())) {
                        current.push(tag);
                        input.value = current.join(', ');
                    }
                };
                host.appendChild(chip);
            });
            host.dataset.ready = '1';
        };

        const setFormType = (type) => {
            document.getElementById('formType').value = type;
            syncFormTypeChips();
        };

        const syncFormTypeChips = () => {
            const val = document.getElementById('formType').value || 'person';
            document.querySelectorAll('.form-type-chip').forEach(chip => {
                chip.classList.toggle('active', chip.dataset.type === val);
            });
            applyPersonaSchema(val);
            updateFormPreview();
        };

        const updateProfilePreviewEl = () => {
            const el = document.getElementById('formProfileImgPreview');
            if (!el) return;
            if (profileImageBase64) {
                el.classList.remove('empty');
                el.style.backgroundImage = `url(${profileImageBase64})`;
            } else {
                el.classList.add('empty');
                el.style.backgroundImage = 'none';
            }
        };

        const updateFormPreview = () => {
            const type = document.getElementById('formType')?.value || 'person';
            const name = document.getElementById('formName')?.value.trim() || 'UNNAMED SUBJECT';
            const status = document.getElementById('formStatus')?.value.trim() || 'DRAFT';
            const host = document.getElementById('formPreviewHost');
            const label = document.getElementById('formPreviewLabel');
            const statusEl = document.getElementById('formPreviewStatus');
            const nameEl = document.getElementById('formPreviewName');
            const subtitleEl = document.getElementById('formPreviewSubtitle');
            if (!host) return;

            if (label) label.textContent = `${(TYPE_LABELS[type] || 'Person').toUpperCase()} BLUEPRINT`;
            if (statusEl) statusEl.textContent = status.toUpperCase();
            if (nameEl) nameEl.textContent = name;

            if (subtitleEl) {
                if (type === 'person') {
                    const previewDoc = {
                        type: 'person',
                        name,
                        dob: document.getElementById('formDOB')?.value || '',
                        location: document.getElementById('formLocation')?.value || '',
                        customFields: customFields.map(f => ({ title: f.title, value: f.value }))
                    };
                    applyPersonPortraitCaption(
                        previewDoc,
                        document.getElementById('formPreviewName'),
                        document.getElementById('formPreviewSubtitle'),
                        document.getElementById('formPortraitCaption')
                    );
                } else {
                    subtitleEl.textContent = '';
                    subtitleEl.style.display = 'none';
                    if (nameEl) nameEl.textContent = name;
                    const captionEl = document.getElementById('formPortraitCaption');
                    if (captionEl) captionEl.style.display = '';
                }
            }

            host.innerHTML = '';
            if (profileImageBase64) {
                const img = document.createElement('img');
                img.className = 'blueprint-img';
                img.src = profileImageBase64;
                img.alt = name;
                host.appendChild(img);
            } else {
                const wrap = document.createElement('div');
                wrap.className = 'blueprint-svg-wrap';
                wrap.innerHTML = getBlueprintSvg(type);
                host.appendChild(wrap);
            }
        };

        const refreshFormChrome = (isEdit = false) => {
            const badge = document.getElementById('formModeBadge');
            const subtitle = document.getElementById('formSubtitle');
            if (badge) {
                badge.textContent = isEdit ? 'Edit Record' : 'New Record';
                badge.classList.toggle('edit-mode', isEdit);
            }
            if (subtitle) {
                subtitle.textContent = isEdit
                    ? 'Update this archive entry. Changes are saved locally and reflected across grid, filters, and detail view.'
                    : 'Build a classified blueprint for a person, business, AI agent, organization, or project. All fields persist locally in your browser.';
            }
            syncFormTypeChips();
            updateProfilePreviewEl();
            updateFormPreview();
        };

        const setFormPanelExpanded = (panel, expanded) => {
            panel.classList.toggle('collapsed', !expanded);
            const btn = panel.querySelector('.form-panel-header');
            if (btn) btn.setAttribute('aria-expanded', expanded ? 'true' : 'false');
        };

        const initFormPanelToggles = () => {
            document.querySelectorAll('.form-panel-header').forEach(btn => {
                if (btn.dataset.bound) return;
                btn.dataset.bound = '1';
                btn.addEventListener('click', () => {
                    const panel = btn.closest('.form-panel');
                    const willExpand = panel.classList.contains('collapsed');
                    setFormPanelExpanded(panel, willExpand);
                });
            });
        };

        const resetFormPanels = (openFirstOnly = true) => {
            document.querySelectorAll('.form-panel').forEach((panel, i) => {
                setFormPanelExpanded(panel, openFirstOnly ? i === 0 : true);
            });
        };

        window.expandAllFormPanels = () => {
            document.querySelectorAll('.form-panel').forEach(panel => setFormPanelExpanded(panel, true));
        };

        window.collapseAllFormPanels = () => {
            document.querySelectorAll('.form-panel').forEach(panel => setFormPanelExpanded(panel, false));
        };

        const fillFormFromDoc = (doc) => {
            document.getElementById('formType').value = doc.type || 'person';
            document.getElementById('formCodename').value = doc.codename || '';
            document.getElementById('formStatus').value = doc.status || '';
            document.getElementById('formName').value = doc.name || '';
            document.getElementById('formOccupation').value = doc.occupation || '';
            document.getElementById('formTags').value = parseTags(doc.tags).join(', ');
            document.getElementById('formAliases').value = doc.aliases || '';
            document.getElementById('formDOB').value = doc.dob || '';
            document.getElementById('formNationality').value = doc.nationality || '';
            document.getElementById('formLocation').value = doc.location || '';
            document.getElementById('formWebsite').value = doc.website || '';
            document.getElementById('formContact').value = doc.contact || '';
            document.getElementById('formHeight').value = doc.height || '';
            document.getElementById('formWeight').value = doc.weight || '';
            document.getElementById('formEyes').value = doc.eyeColor || '';
            document.getElementById('formHair').value = doc.hairColor || '';
            document.getElementById('formCapabilities').value = doc.capabilities || '';
            document.getElementById('formAffiliations').value = doc.affiliations || '';
            document.getElementById('formTechStack').value = doc.techStack || '';
            document.getElementById('formMission').value = doc.mission || '';
            document.getElementById('formIntelligence').value = doc.intelligence || '';
            document.getElementById('formBio').value = doc.bio || '';
            profileImageBase64 = doc.profileImage || '';
            updateProfilePreviewEl();
            galleryImages = doc.gallery ? [...doc.gallery] : [];
            customFields = doc.customFields ? doc.customFields.map(f => ({ ...f })) : [];
            dossierLinks = doc.links ? doc.links.map(l => ({ ...l })) : [];
            dossierVideos = doc.videos ? doc.videos.map(v => ({ ...v })) : [];
            dossierFiles = doc.files ? doc.files.map(f => ({ ...f })) : [];
            renderFormGalleryPreview();
            renderCustomFieldsForm();
            renderLinksForm();
            renderVideosForm();
            renderFilesForm();
            refreshFormChrome(true);
        };

        const clearForm = () => {
            ['formCodename','formStatus','formName','formOccupation','formTags','formAliases','formDOB','formNationality','formLocation','formWebsite','formContact','formHeight','formWeight','formEyes','formHair','formCapabilities','formAffiliations','formTechStack','formMission','formIntelligence','formBio'].forEach(id => {
                document.getElementById(id).value = '';
            });
            document.getElementById('formType').value = 'person';
            profileImageBase64 = '';
            updateProfilePreviewEl();
            galleryImages = [];
            customFields = [];
            dossierLinks = [];
            dossierVideos = [];
            dossierFiles = [];
            document.getElementById('formGalleryPreview').innerHTML = '';
            renderCustomFieldsForm();
            renderLinksForm();
            renderVideosForm();
            renderFilesForm();
            refreshFormChrome(false);
        };

        const showForm = async (id = null) => {
            docsView = 'form';
            dossierGrid.style.display = 'none';
            dossierDetail.style.display = 'none';
            dossierForm.style.display = 'flex';
            setGridControlsVisible(false);
            const paginationEl = document.getElementById('docsPagination');
            if (paginationEl) paginationEl.classList.add('hidden');

            renderFormTypeChips();
            renderFormTagExamples();
            initFormPanelToggles();
            applyPersonaSchema(document.getElementById('formType').value || 'person');

            if (id) {
                const doc = await fetchProfileById(id);
                if (!doc) return;
                activeDossierId = id;
                document.getElementById('formTitle').textContent = 'Modify Operational Dossier';
                fillFormFromDoc(doc);
                resetFormPanels(false);
            } else {
                activeDossierId = null;
                profileImageBase64 = '';
                galleryImages = [];
                customFields = [];
                dossierLinks = [];
                dossierVideos = [];
                dossierFiles = [];
                document.getElementById('formTitle').textContent = 'Initialize Operational Dossier';
                clearForm();
                resetFormPanels(true);
            }
            updateDocsBackButton();
        };

        const cancelForm = () => {
            if (activeDossierId) {
                showDetail(activeDossierId);
            } else {
                showGrid();
            }
        };

        // Render functions
        const createDossierCardEl = (doc) => {
            const card = document.createElement('div');
            card.className = 'dossier-card' + (doc.isDefault ? ' default-card' : '');
            card.onclick = () => showDetail(doc.id);

            const avatar = document.createElement('div');
            avatar.className = 'avatar';
            if (doc.profileImage) {
                const wrap = document.createElement('div');
                wrap.className = 'blueprint-svg-wrap';
                const img = document.createElement('img');
                img.className = 'blueprint-img';
                img.loading = 'lazy';
                img.src = doc.profileImage;
                img.alt = doc.name;
                wrap.appendChild(img);
                avatar.appendChild(wrap);
            } else {
                const wrap = document.createElement('div');
                wrap.className = 'blueprint-svg-wrap';
                wrap.innerHTML = getCompactBlueprintHtml(doc.type || 'person');
                avatar.appendChild(wrap);
            }

            const badge = document.createElement('span');
            badge.className = 'type-badge';
            badge.textContent = TYPE_LABELS[doc.type] || 'Person';
            avatar.appendChild(badge);
            card.appendChild(avatar);

            const isPerson = (doc.type || 'person') === 'person' && !doc.isDefault;
            const cap = isPerson ? getPersonPortraitCaption(doc) : null;

            const name = document.createElement('div');
            name.className = 'name';
            name.textContent = cap?.name || doc.name || 'Unknown';
            card.appendChild(name);

            if (cap?.genderLine) {
                const genderEl = document.createElement('div');
                genderEl.className = 'card-gender';
                genderEl.textContent = cap.genderLine;
                card.appendChild(genderEl);
            }

            const loc = isPerson ? (assembleNaturalLocation(doc) || doc.location || '') : '';
            if (loc) {
                const sub = document.createElement('div');
                sub.className = 'card-subtitle';
                sub.textContent = loc.length > 28 ? loc.slice(0, 26) + '…' : loc;
                card.appendChild(sub);
            } else if (!isPerson) {
                const subtitle = getDossierCardSubtitle(doc);
                if (subtitle) {
                    const sub = document.createElement('div');
                    sub.className = 'card-subtitle';
                    sub.textContent = subtitle;
                    card.appendChild(sub);
                } else if (doc.codename) {
                    const sub = document.createElement('div');
                    sub.className = 'card-subtitle';
                    sub.textContent = doc.codename;
                    card.appendChild(sub);
                }
            }

            const tags = parseTags(doc.tags);
            if (tags.length) {
                const tagRow = document.createElement('div');
                tagRow.className = 'card-tags';
                tags.slice(0, 3).forEach(t => {
                    const span = document.createElement('span');
                    span.className = 'card-tag';
                    span.textContent = t;
                    tagRow.appendChild(span);
                });
                if (tags.length > 3) {
                    const more = document.createElement('span');
                    more.className = 'card-tag';
                    more.textContent = `+${tags.length - 3}`;
                    tagRow.appendChild(more);
                }
                card.appendChild(tagRow);
            }

            return card;
        };

        const diagnoseSearchMissHint = (q) => {
            if (!q || getArchiveCount() < 1000) return '';
            if (profileStoreMode) {
                return `No matches for “${q}”. If names show as “Record N”, use Delete database and re-import your file.`;
            }
            let recordStyle = 0;
            let blobHits = 0;
            const n = Math.min(800, dossiers.length);
            for (let i = 0; i < n; i++) {
                const d = dossiers[i];
                if (/^Record\s+\d+/i.test(String(d.name || '').trim())) recordStyle++;
                if (getDossierSearchMeta(d).searchBlob.includes(q)) blobHits++;
            }
            if (recordStyle > n * 0.55 && blobHits === 0) {
                return `No matches for “${q}”. Profiles look imported without searchable names — use Delete database and re-import your file.`;
            }
            return '';
        };

        const appendSearchEmptyPanel = (container) => {
            const panel = document.createElement('div');
            panel.className = 'grid-search-empty';
            panel.id = 'gridSearchEmptyPanel';
            container.appendChild(panel);
            renderArchiveSummaryPanel(panel);
            return panel;
        };

        const renderGrid = async () => {
            syncSearchQueryFromInput();
            const gen = ++gridRenderGen;
            const startIndex = (gridPage - 1) * docsPageSize;
            const browseIdle = isBrowseWithoutSearch();
            const showArchiveSummary = shouldShowArchiveSummary();

            const shellMsg = browseIdle
                ? `${getArchiveCount().toLocaleString()} profiles in database — search to display results`
                : profileStoreMode
                ? `Local profile database · ${getArchiveCount().toLocaleString()} profiles · loading page…`
                : archiveLoadState.previewMode
                    ? `Preview · ${archiveLoadState.loaded.toLocaleString()} / ${archiveLoadState.total.toLocaleString()}…`
                    : 'Loading page…';
            paintGridShell(shellMsg);

            let pageItems, total, sortPending, filterPending;
            try {
                ({ items: pageItems, total, sortPending, filterPending } = await getArchivePageAsync(startIndex, docsPageSize));
            } catch (err) {
                console.warn('Grid page load failed', err);
                pageItems = [];
                total = getArchiveCount();
                sortPending = false;
                filterPending = false;
                updateGridLoadHint('Could not load profiles — retrying…');
            }

            if (gen !== gridRenderGen) return;
            const totalPages = Math.max(1, Math.ceil(Math.max(total, 1) / docsPageSize));
            if (!filterPending && gridPage > totalPages) {
                gridPage = totalPages;
                scheduleRenderGrid({ force: true });
                return;
            }

            renderPagination(total, totalPages, startIndex, sortPending || filterPending);

            dossierGrid.innerHTML = '';
            dossierGrid.classList.add('is-loading-profiles');

            const loadHint = document.createElement('div');
            loadHint.className = 'grid-load-hint';
            loadHint.id = 'gridLoadHint';
            if (filterPending) {
                const q = getActiveSearchQuery();
                const totalProfiles = getArchiveCount();
                loadHint.textContent = q
                    ? `Searching ${totalProfiles.toLocaleString()} profiles for “${q.length > 28 ? q.slice(0, 25) + '…' : q}”…`
                    : `Applying filters to ${totalProfiles.toLocaleString()} profiles…`;
                dossierGrid.appendChild(loadHint);
            } else if (pageItems.length) {
                loadHint.textContent = archiveLoadState.previewMode
                    ? `Latest imports preview · loading ${archiveLoadState.loaded.toLocaleString()} / ${archiveLoadState.total.toLocaleString()}…`
                    : archiveLoadState.loading
                        ? `Showing ${pageItems.length} profiles · ${archiveLoadState.loaded.toLocaleString()} loaded so far…`
                        : sortPending
                            ? `Showing profiles · sorting ${total.toLocaleString()} entries…`
                            : profileStoreMode
                                ? `Search results · ${total.toLocaleString()} match${total === 1 ? '' : 'es'} · rendering page…`
                                : `Rendering ${pageItems.length} profiles…`;
                dossierGrid.appendChild(loadHint);
            } else if (showArchiveSummary) {
                appendSearchEmptyPanel(dossierGrid);
            } else if (getActiveSearchQuery() && !hasActiveSearchQuery() && requiresSearchToBrowse()) {
                loadHint.className = 'grid-search-empty';
                loadHint.innerHTML = `<div class="grid-search-empty-title">Keep typing to search</div><div class="grid-search-empty-sub">Enter at least ${getMinSearchQueryLength()} characters to search ${getArchiveCount().toLocaleString()} profiles.</div>`;
                dossierGrid.appendChild(loadHint);
            } else if (getActiveSearchQuery() || activeTypeFilter !== 'all' || activeTagFilter !== 'all' || activeCountryFilter !== 'all') {
                const q = getActiveSearchQuery();
                const missHint = !filterPending ? diagnoseSearchMissHint(q) : '';
                loadHint.textContent = missHint || (q
                    ? `No profiles match “${q}”.`
                    : 'No profiles match the current filters.');
                dossierGrid.appendChild(loadHint);
            }

            const finishRender = () => {
                if (gen !== gridRenderGen) return;
                loadHint?.remove();
                dossierGrid.classList.remove('is-loading-profiles');
            };

            if (filterPending) {
                dossierGrid.classList.remove('is-loading-profiles');
                return;
            }

            if (showArchiveSummary) {
                dossierGrid.classList.remove('is-loading-profiles');
                return;
            }

            if (!pageItems.length) {
                dossierGrid.classList.remove('is-loading-profiles');
                return;
            }

            const renderChunk = (from) => {
                if (gen !== gridRenderGen) return;
                const end = Math.min(from + GRID_RENDER_CHUNK, pageItems.length);
                const frag = document.createDocumentFragment();
                for (let i = from; i < end; i++) {
                    frag.appendChild(createDossierCardEl(pageItems[i]));
                }
                if (loadHint.parentNode === dossierGrid) {
                    dossierGrid.insertBefore(frag, loadHint);
                } else {
                    dossierGrid.appendChild(frag);
                }
                if (end < pageItems.length) {
                    requestAnimationFrame(() => renderChunk(end));
                } else {
                    finishRender();
                }
            };

            if (pageItems.length <= GRID_RENDER_CHUNK) {
                const frag = document.createDocumentFragment();
                pageItems.forEach(doc => frag.appendChild(createDossierCardEl(doc)));
                if (loadHint.parentNode === dossierGrid) {
                    dossierGrid.insertBefore(frag, loadHint);
                } else {
                    dossierGrid.appendChild(frag);
                }
                finishRender();
            } else {
                requestAnimationFrame(() => renderChunk(0));
            }
        };

        const renderPagination = (totalItems, totalPages, startIndex, sortPending = false) => {
            const bar = document.getElementById('docsPagination');
            const info = document.getElementById('docsPageInfo');
            const controls = document.getElementById('docsPageControls');
            if (!bar || !info || !controls) return;

            if (docsView !== 'grid') {
                bar.classList.add('hidden');
                return;
            }

            bar.classList.remove('hidden');
            const loadingNote = archiveLoadState.loading && archiveLoadState.total > archiveLoadState.loaded
                ? ` · loading ${archiveLoadState.loaded.toLocaleString()} / ${archiveLoadState.total.toLocaleString()}…`
                : '';
            const sortNote = sortPending
                ? (getActiveSearchQuery() || activeTypeFilter !== 'all' || activeTagFilter !== 'all' || activeCountryFilter !== 'all'
                    ? ' · searching archive…'
                    : ' · sorting archive…')
                : '';
            if (totalItems <= docsPageSize) {
                info.textContent = totalItems
                    ? `${totalItems.toLocaleString()} profile${totalItems === 1 ? '' : 's'} in archive${sortNote}${loadingNote}`
                    : (isBrowseWithoutSearch()
                        ? `${getArchiveCount().toLocaleString()} profiles in database — search to view`
                        : sortPending
                        ? (getActiveSearchQuery()
                            ? `Searching archive for “${getActiveSearchQuery()}”…`
                            : 'Applying filters…')
                        : (archiveLoadState.loading ? `Loading archive…${loadingNote}` : (getActiveSearchQuery() ? `No profiles match “${getActiveSearchQuery()}”.` : 'No profiles yet')));
                controls.innerHTML = '';
                renderArchiveSyncProgressBar();
                return;
            }

            const endIndex = Math.min(startIndex + docsPageSize, totalItems);
            info.textContent = `Showing ${(startIndex + 1).toLocaleString()}–${endIndex.toLocaleString()} of ${totalItems.toLocaleString()} profiles · Page ${gridPage.toLocaleString()} of ${totalPages.toLocaleString()}${sortNote}${loadingNote}`;

            controls.innerHTML = '';
            const addBtn = (label, page, opts = {}) => {
                const btn = document.createElement('button');
                btn.type = 'button';
                btn.className = 'docs-page-btn' + (opts.active ? ' active' : '');
                btn.textContent = label;
                btn.disabled = !!opts.disabled;
                if (!opts.disabled) btn.onclick = () => goToGridPage(page);
                controls.appendChild(btn);
            };

            addBtn('First', 1, { disabled: gridPage <= 1 });
            addBtn('Prev', gridPage - 1, { disabled: gridPage <= 1 });

            const windowSize = 5;
            let startPage = Math.max(1, gridPage - Math.floor(windowSize / 2));
            let endPage = Math.min(totalPages, startPage + windowSize - 1);
            startPage = Math.max(1, endPage - windowSize + 1);

            for (let p = startPage; p <= endPage; p++) {
                addBtn(String(p), p, { active: p === gridPage });
            }

            addBtn('Next', gridPage + 1, { disabled: gridPage >= totalPages });
            addBtn('Last', totalPages, { disabled: gridPage >= totalPages });
            renderArchiveSyncProgressBar();
        };

        const renderFormGalleryPreview = () => {
            const prev = document.getElementById('formGalleryPreview');
            prev.innerHTML = '';
            galleryImages.forEach((img, idx) => {
                const item = document.createElement('div');
                item.className = 'gallery-item';
                item.style.backgroundImage = `url(${img})`;
                
                const del = document.createElement('button');
                del.className = 'delete-img-btn';
                del.innerHTML = '&times;';
                del.onclick = (e) => {
                    e.stopPropagation();
                    galleryImages.splice(idx, 1);
                    renderFormGalleryPreview();
                };
                item.appendChild(del);
                prev.appendChild(item);
            });
        };

        // File upload handles
        document.getElementById('formProfileImgInput').addEventListener('change', (e) => {
            const file = e.target.files[0];
            if (!file) return;
            const r = new FileReader();
            r.onload = () => {
                profileImageBase64 = r.result;
                updateProfilePreviewEl();
                updateFormPreview();
            };
            r.readAsDataURL(file);
        });

        document.getElementById('formGalleryInput').addEventListener('change', (e) => {
            const files = Array.from(e.target.files);
            files.forEach(file => {
                const r = new FileReader();
                r.onload = () => {
                    galleryImages.push(r.result);
                    renderFormGalleryPreview();
                };
                r.readAsDataURL(file);
            });
        });

        document.getElementById('formFilesInput').addEventListener('change', (e) => {
            const files = Array.from(e.target.files);
            files.forEach(file => {
                const r = new FileReader();
                r.onload = () => {
                    dossierFiles.push({
                        id: uid(),
                        name: file.name,
                        data: r.result,
                        mime: file.type || 'application/octet-stream',
                        size: file.size
                    });
                    renderFilesForm();
                };
                r.readAsDataURL(file);
            });
            e.target.value = '';
        });

        document.getElementById('formName').addEventListener('input', updateFormPreview);
        document.getElementById('formStatus').addEventListener('input', updateFormPreview);
        document.getElementById('formDOB')?.addEventListener('input', updateFormPreview);
        document.getElementById('formLocation')?.addEventListener('input', updateFormPreview);
        document.getElementById('formType').addEventListener('change', syncFormTypeChips);

        // Save Operational Dossier
        const saveDossier = async () => {
            const nameVal = document.getElementById('formName').value.trim();
            if (!nameVal) {
                alert('Please enter a name for the dossier.');
                return;
            }

            const existing = activeDossierId ? await fetchProfileById(activeDossierId) : null;
            const newDoc = {
                id: activeDossierId || 'dossier_' + Date.now(),
                type: document.getElementById('formType').value || 'person',
                codename: document.getElementById('formCodename').value.trim(),
                status: document.getElementById('formStatus').value.trim(),
                tags: parseTags(document.getElementById('formTags').value),
                name: nameVal,
                occupation: document.getElementById('formOccupation').value.trim(),
                aliases: document.getElementById('formAliases').value.trim(),
                dob: document.getElementById('formDOB').value.trim(),
                nationality: document.getElementById('formNationality').value.trim(),
                location: document.getElementById('formLocation').value.trim(),
                website: document.getElementById('formWebsite').value.trim(),
                contact: document.getElementById('formContact').value.trim(),
                height: document.getElementById('formHeight').value.trim(),
                weight: document.getElementById('formWeight').value.trim(),
                eyeColor: document.getElementById('formEyes').value.trim(),
                hairColor: document.getElementById('formHair').value.trim(),
                capabilities: document.getElementById('formCapabilities').value.trim(),
                affiliations: document.getElementById('formAffiliations').value.trim(),
                techStack: document.getElementById('formTechStack').value.trim(),
                mission: document.getElementById('formMission').value.trim(),
                intelligence: document.getElementById('formIntelligence').value.trim(),
                bio: document.getElementById('formBio').value.trim(),
                profileImage: profileImageBase64,
                gallery: galleryImages,
                customFields: customFields.filter(f => f.title.trim() || f.value.trim()),
                links: dossierLinks.filter(l => l.url.trim()),
                videos: dossierVideos.filter(v => v.url.trim()),
                files: dossierFiles,
                dbSource: existing?.dbSource || null,
                matchKeys: existing?.matchKeys || null,
                createdAt: existing?.createdAt || Date.now(),
                isDefault: existing?.isDefault || false
            };

            await persistProfileRecord(newDoc, { isNew: !activeDossierId });
            invalidateListCaches();
            showDetail(newDoc.id);
        };
        window.saveDossier = saveDossier;

        // Actions
        document.getElementById('editDossierBtn').onclick = () => showForm(activeDossierId);
        document.getElementById('deleteDossierBtn').onclick = async () => {
            if (confirm('Permanently wipe this dossier from system records?')) {
                await removeProfileRecord(activeDossierId);
                invalidateListCaches();
                invalidateArchiveSourceStatsCache();
                refreshArchiveSourceStatsAfterImport().catch(() => {});
                showGrid();
            }
        };

        const applySearchFilter = () => {
            syncSearchQueryFromInput();
            searchScanGeneration++;
            gridPage = 1;
            bumpFilteredList();
            const q = getActiveSearchQuery();
            if (!q) {
                // no search query — hide the progress bar
                renderSearchProgress(0, 0, 0, true);
            }
            if (!profileStoreMode && getArchiveCount() > SORT_ASYNC_THRESHOLD && q) {
                warmSearchMetaAsync().catch(() => {});
            }
            if (docsView === 'grid') scheduleRenderGrid({ force: true });
        };

        globalSearchInput?.addEventListener('input', (e) => {
            searchQuery = e.target.value;
            clearTimeout(searchDebounceTimer);
            const q = normalizeSearchQuery(searchQuery);
            if (!q) {
                applySearchFilter();
                return;
            }
            searchDebounceTimer = setTimeout(applySearchFilter, SEARCH_DEBOUNCE_MS);
        });

        globalSearchInput?.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
                clearTimeout(searchDebounceTimer);
                applySearchFilter();
            }
        });

        globalSearchInput?.addEventListener('search', () => {
            clearTimeout(searchDebounceTimer);
            applySearchFilter();
        });

        const docsPageSizeSelect = document.getElementById('docsPageSizeSelect');
        if (docsPageSizeSelect) {
            docsPageSizeSelect.addEventListener('change', (e) => {
                docsPageSize = parseInt(e.target.value, 10) || 48;
                gridPage = 1;
                renderGrid();
            });
        }

        window.addEventListener('hashchange', async () => {
            const id = parseDocsHash();
            if (id) {
                const doc = await fetchProfileById(id);
                if (doc) {
                    showDetail(id);
                    return;
                }
            }
            if (docsView === 'detail') {
                showGrid();
            }
        });

        // Eye Canvas background replicate
        const eyeWanderingSvg = `
            <svg class="eye-wandering" viewBox="0 0 100 100" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">
                <circle cx="50" cy="50" r="48" fill="none" stroke="rgba(255, 255, 255, 0.2)" stroke-width="1" />
                <path d="M10 50 Q50 15 90 50 Q50 85 10 50 Z" fill="none" stroke="rgba(255, 255, 255, 0.4)" stroke-width="1.5" />
                <circle cx="50" cy="50" r="18" fill="none" stroke="rgba(255, 255, 255, 0.3)" stroke-width="1.5" />
                <circle id="iris" cx="50" cy="50" r="8" fill="rgba(255, 255, 255, 0.7)" />
            </svg>
        `;
        document.getElementById('bgEyeCanvas').innerHTML = eyeWanderingSvg;

        // Animate Iris slightly
        const iris = document.getElementById('iris');
        document.addEventListener('mousemove', (e) => {
            const x = (e.clientX / window.innerWidth) - 0.5;
            const y = (e.clientY / window.innerHeight) - 0.5;
            iris.setAttribute('cx', 50 + x * 10);
            iris.setAttribute('cy', 50 + y * 10);
        });

        // Noise canvas
        const noiseCanvas = document.getElementById('noiseCanvas');
        const noiseCtx = noiseCanvas.getContext('2d');
        const resizeNoise = () => { noiseCanvas.width = window.innerWidth; noiseCanvas.height = window.innerHeight; };
        window.addEventListener('resize', resizeNoise);
        resizeNoise();

        const renderNoise = () => {
            if (!noiseCanvas.width || !noiseCanvas.height) { requestAnimationFrame(renderNoise); return; }
            const imgData = noiseCtx.createImageData(noiseCanvas.width, noiseCanvas.height);
            const data = imgData.data;
            for (let i = 0; i < data.length; i += 4) {
                const val = Math.random() * 255;
                data[i] = val;
                data[i+1] = val;
                data[i+2] = val;
                data[i+3] = 15;
            }
            noiseCtx.putImageData(imgData, 0, 0);
            requestAnimationFrame(renderNoise);
        };
        renderNoise();

        // Render ascii logo
        const asciiContainer = document.getElementById('asciiContainer');
        const changeAscii = () => {
            if (typeof asciiVariants !== 'undefined' && asciiVariants.length > 0) {
                const variant = asciiVariants[Math.floor(Math.random() * asciiVariants.length)].trim();
                asciiContainer.innerText = variant;
                
                const lines = variant.split('\n');
                const maxLines = lines.length;
                const maxLineLen = Math.max(...lines.map(l => l.length));
                
                const fontSizeW = 48 / (maxLineLen * 0.6);
                const fontSizeH = 24 / (maxLines * 1.1);
                
                const newFontSize = Math.min(fontSizeW, fontSizeH);
                asciiContainer.style.fontSize = Math.max(2, Math.min(newFontSize, 10)) + 'px';
            }
        };

        changeAscii();
        setInterval(changeAscii, 2500);

        // Init — shell first, then progressive archive load
        (async () => {
            repairImportRunnerOnLoad();
            if (IS_BACKGROUND_IMPORT) {
                await loadData();
                await restoreImportWorkflowUi({ autoResume: true });
                window.setInterval(async () => {
                    if (importState.running || importState.phase === 'analyzing') return;
                    const importJob = loadImportJob();
                    const analysisJob = loadAnalysisJob();
                    const importActive = importJob && !importJob.stopped && importJob.phase !== 'done' && importJob.phase !== 'idle';
                    const analysisActive = analysisJob && analysisJob.phase === 'analyzing';
                    if (importActive || analysisActive) {
                        await restoreImportWorkflowUi({ autoResume: true });
                    }
                }, 2000);
                return;
            }

            showArchiveShell();
            await yieldToMainThread();

            const shouldFreshStart = new URLSearchParams(location.search).get('reset') === '1';
            if (shouldFreshStart) {
                await resetDocsArchiveCompletely({ skipConfirm: true });
                archiveInstantBootDone = false;
                const resetUrl = new URL(location.href);
                resetUrl.searchParams.delete('reset');
                history.replaceState(null, '', resetUrl.pathname + resetUrl.search + resetUrl.hash);
            }

            const hashId = parseDocsHash();
            archiveGridPainted = false;

            await bootArchiveInstant();
            if (await archiveNeedsLegacyMigration()) {
                const total = await readLegacyArchiveCountFast();
                setArchiveSyncProgress(0, total, 'migration');
            } else if (profileStoreMode) {
                updateGridLoadHint('Counting profiles in local database…');
                const n = await syncArchiveProfileCountFromStore();
                setArchiveSyncProgress(n, n, 'idle', true);
            }
            await paintArchiveGrid(hashId);
            updateSearchInputPlaceholder();
            hideBootOverlay();

            const onArchiveProgress = (loaded, total, state = {}) => {
                if (!state.done && total) {
                    setArchiveSyncProgress(loaded, total, state.background ? 'migration' : 'idle', false);
                    const msg = state.background
                        ? `Upgrading local database… ${loaded.toLocaleString()} / ${total.toLocaleString()} (${getArchiveSyncPercent()}%)`
                        : state.firstPaint
                            ? `Showing first profiles · loaded ${loaded.toLocaleString()} / ${total.toLocaleString()}…`
                            : `Loaded ${loaded.toLocaleString()} / ${total.toLocaleString()} profiles…`;
                    updateGridLoadHint(msg);
                }
                if (state.done && profileStoreMode) {
                    archiveProfileCount = Math.max(archiveProfileCount, total || loaded);
                    setArchiveSyncProgress(total || loaded, total || loaded, 'idle', true);
                }
                if (archiveGridPainted && (state.partial || state.done)) {
                    if (state.done && profileStoreMode) {
                        archiveLoadState.loading = false;
                        archiveBackgroundSync = false;
                        scheduleRenderGrid({ force: true });
                    } else if (state.partial) {
                        schedulePaginationOnlyUpdate();
                    }
                }
            };

            const importRestorePromise = shouldFreshStart ? Promise.resolve() : (async () => {
                if (isBackgroundRunnerActive()) {
                    await restoreImportWorkflowUi({ autoResume: false });
                } else {
                    clearRunnerLock('background');
                    if (hasActiveImportOrAnalysisJob()) claimForegroundImportRunner();
                    await restoreImportWorkflowUi({ autoResume: true });
                }
            })();

            const withTimeout = (p, ms, name) => {
                return Promise.race([
                    p,
                    new Promise((resolve) => setTimeout(() => {
                        console.warn('Timeout waiting for', name);
                        resolve(null);
                    }, ms))
                ]);
            };

            Promise.all([
                importRestorePromise,
                withTimeout(loadData(onArchiveProgress), 20000, 'loadData'),
                withTimeout(ensureArchiveFullySynced(onArchiveProgress), 25000, 'ensureArchiveFullySynced')
            ]).then(async () => {
                await removeDeusPersonaFromArchive();

                if (!localStorage.getItem('deus_docs_clean_v2')) {
                    await purgeImportedDossiers();
                    await clearAllImportStorage();
                    localStorage.removeItem('deus_docs_import_purged_v1');
                    localStorage.setItem('deus_docs_clean_v2', '1');
                }

                archiveLoadState.loading = false;
                archiveBackgroundSync = false;
                renderFilterBar();

                if (profileStoreMode) {
                    repairArchiveCountInBackground();
                    updateSearchInputPlaceholder();
                    if (!isBrowseWithoutSearch()) scheduleRenderGrid({ force: true });
                } else if (getArchiveCount() > SORT_ASYNC_THRESHOLD) {
                    warmSortedListAsync()
                        .then(() => scheduleRenderGrid({ force: true }))
                        .catch(() => scheduleRenderGrid({ force: true }));
                } else {
                    scheduleRenderGrid({ force: true });
                }

                if (!profileStoreMode && getArchiveCount() > 500) {
                    buildFilterIndexAsync().then(() => renderFilterBar());
                }
                if (!profileStoreMode && !requiresSearchToBrowse() && getArchiveCount() > SORT_ASYNC_THRESHOLD) {
                    warmSearchMetaAsync().catch(() => {});
                }
            }).catch((err) => {
                console.warn('Background archive sync failed', err);
                archiveLoadState.loading = false;
                scheduleRenderGrid({ force: true });
            });

            if (profileStoreMode) {
                syncArchiveProfileCountFromStore().then((n) => {
                    updateSearchInputPlaceholder();
                    if (n > 0 && n <= 5000) {
                        DeusProfileStore.hasLegacyArchive().then((legacy) => {
                            if (!legacy.present) {
                                updateGridLoadHint(
                                    `Only ${n.toLocaleString()} profiles found in database. If you expected ~2M, use Clear archive and re-import your file.`
                                );
                            }
                        }).catch(() => {});
                    }
                }).catch(() => {});
            }

            if (new URLSearchParams(location.search).get('test') === 'search') {
                window.__deusSearchDiag = (q = 'dim') => {
                    const needle = String(q || '').toLowerCase();
                    let nameHits = 0;
                    let blobHits = 0;
                    let recordNames = 0;
                    const sampleSize = Math.min(dossiers.length, 10000);
                    for (let i = 0; i < sampleSize; i++) {
                        const d = dossiers[i];
                        if (/^Record\s+\d+/i.test(String(d.name || ''))) recordNames++;
                        if (String(d.name || '').toLowerCase().includes(needle)) nameHits++;
                        if (getDossierSearchMeta(d).searchBlob.includes(needle)) blobHits++;
                    }
                    return {
                        archiveTotal: dossiers.length,
                        sampleSize,
                        nameHitsInSample: nameHits,
                        searchBlobHitsInSample: blobHits,
                        recordNameStyleInSample: recordNames,
                        activeQuery: getActiveSearchQuery(),
                        filteredTotal: filteredCache.indices?.length ?? null
                    };
                };
                window.__deusRunSearchSelfTest = async () => {
                    const line = '972502007124 - https://www.facebook.com/100000953830004 - Lazarevich Dima';
                    const mk = { emails: [], phones: ['972502007124'], usernames: [], fbIds: [] };
                    const samples = [
                        { id: 't1', type: 'person', name: 'Lazarevich Dima', contact: '972502007124', matchKeys: mk, dbSource: { rawLine: line, row: { phone: '972502007124', name: 'Lazarevich Dima' } }, tags: ['Imported'], customFields: [], links: [] },
                        { id: 't2', type: 'person', name: line, contact: '', matchKeys: { emails: [], phones: [], usernames: [], fbIds: [] }, dbSource: { rawLine: line }, tags: ['Imported'], customFields: [], links: [] },
                        { id: 't3', type: 'person', name: 'Record 999', contact: '972502225644', matchKeys: { emails: ['d.dodzin@gmail.com'], phones: ['972502225644'], usernames: [], fbIds: [] }, dbSource: { rawLine: '972502225644 - d.dodzin@gmail.com - https://www.facebook.com/1829842143 - Dodzin Dima' }, tags: ['Imported'], customFields: [], links: [] }
                    ];
                    const saved = dossiers;
                    dossiers = samples;
                    bumpFilteredList();
                    const input = document.getElementById('globalSearchInput');
                    if (input) input.value = 'dim';
                    searchQuery = 'dim';
                    applySearchFilter();
                    await new Promise(r => setTimeout(r, 50));
                    const syncTotal = buildFilteredIndicesSync('dim').length;
                    dossiers = saved;
                    bumpFilteredList();
                    return { ok: syncTotal === 3, syncTotal, expected: 3 };
                };
                window.__deusRunSearchSelfTest().then(r => {
                    console.log('[DEUS search self-test]', r);
                    window.__deusSearchSelfTestResult = r;
                });
            }

            if (new URLSearchParams(location.search).get('test') === '1') {
                window.__deusTestDirectImport = async (assetUrl) => {
                    const resp = await fetch(assetUrl);
                    const blob = await resp.blob();
                    const file = new File([blob], assetUrl.split('/').pop() || 'import.tsv', { lastModified: Date.now() });
                    await ensureImportFileCached(file);
                    clearRunnerLock('test');
                    claimForegroundImportRunner();
                    const detected = await detectDatabaseFormat(file);
                    importState.jobId = 'test_' + Date.now();
                    importState.fileName = file.name;
                    importState.fileSize = file.size;
                    importState.fileLastModified = file.lastModified;
                    importState.storedInIdb = true;
                    importState.fileFormat = detected.format;
                    importState.formatLabel = detected.label;
                    importState.importMode = detected.importMode;
                    importState.totalChunks = planImportChunks(file.size, detected.importMode === 'structured').totalChunks;
                    importState.phase = 'extracting';
                    importState.stopped = false;
                    importState.paused = false;
                    importState.recordsFound = 0;
                    importState.recordsCreated = 0;
                    importState.recordsMerged = 0;
                    importState.pipelineMeta = {
                        forceDirectMap: true,
                        directMap: true,
                        columns: detected.columns || null,
                        delim: detected.delim || null,
                        hasHeader: detected.hasHeader !== false
                    };
                    setImportBarVisible(true);
                    await executeImportLoop(file, 0, detected);
                    const people = dossiers.filter(d => !d.isDefault && (d.type || 'person') === 'person');
                    return {
                        phase: importState.phase,
                        created: importState.recordsCreated,
                        merged: importState.recordsMerged,
                        total: dossiers.length,
                        people: people.length,
                        samples: people.slice(0, 5).map(d => ({
                            name: d.name,
                            gender: getPersonGender(d),
                            age: getPersonAge(d)
                        }))
                    };
                };
            }
        })();
    

