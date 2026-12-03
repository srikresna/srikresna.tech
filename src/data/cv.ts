import { site } from "./site";

export interface CvExperience {
    organization: string;
    location: string;
    role: string;
    period: string;
    context?: string;
    highlights: readonly string[];
}

export interface CvEducation {
    institution: string;
    location: string;
    degree: string;
    gpa: string;
    period: string;
    highlights: readonly string[];
}

export interface CvProject {
    year: string;
    title: string;
    description: string;
    href?: string;
}

export interface CvCredential {
    year: string;
    title: string;
    issuer?: string;
    detail?: string;
}

export interface CvSkillGroup {
    category: string;
    items: readonly string[];
}

export const cv = {
    name: site.name,
    role: "Fullstack & Industrial IoT / Data Scientist",
    location: "Indonesia",
    email: site.email,
    linkedin: `linkedin.com/in/${site.linkedin}`,
    linkedinUrl: `https://www.linkedin.com/in/${site.linkedin}`,
    github: `github.com/${site.github}`,
    githubUrl: `https://github.com/${site.github}`,
    website: "srikresna.tech",
    websiteUrl: site.url,
    summary:
        "Fullstack & Industrial IoT / Data Scientist with 2+ years of hands-on experience designing, developing, and integrating Industry 4.0 web applications across manufacturing, energy, and FMCG environments. Experienced in bridging OT and IT systems, working closely with Kepware OPC UA servers, PLCs, Modbus telemetry, and REST APIs to build scalable real-time monitoring, Statistical Process Control (SPC), and predictive maintenance platforms for 100+ industrial machines, reducing manual monitoring effort by 75%.",
    experience: [
        {
            organization: "PT. Amerta Indah Otsuka",
            location: "Indonesia",
            role: "Data Scientist & Full-Stack IoT Application Developer Intern",
            period: "Jan 2025 – Present",
            context:
                "Leading multinational FMCG company and subsidiary of Japan's Otsuka Pharmaceutical.",
            highlights: [
                "Architected and built a full-stack, web-based predictive maintenance and condition monitoring platform for 100+ industrial machines and 100+ sensors (HVAC, CIP/SIP systems, and centrifugal pumps), integrating deep learning anomaly detection and pre-alarm alerting to reduce manual monitoring effort by 75%.",
                "Bridged Operational Technology (OT) and Information Technology (IT) systems by working closely with Kepware OPC UA servers connected to PLCs and Modbus-based industrial equipment, enabling real-time telemetry ingestion that drove a 30% increase in operational efficiency and production cost savings.",
                "Designed and developed a user-centric web analytics and reporting interface for non-technical plant stakeholders using modern web technologies (JavaScript/TypeScript, HTML, CSS, Python, REST APIs, and SQL databases), accelerating operational decision-making.",
                "Implemented real-time Statistical Process Control (SPC), time-series forecasting, and anomaly detection workflows across manufacturing and operational use cases.",
            ],
        },
        {
            organization: "PT Dicoding Akademi Indonesia",
            location: "Indonesia",
            role: "Machine Learning Facilitator",
            period: "Jan 2024 – Mar 2026",
            context:
                "Leading Indonesian technology education platform and developer ecosystem.",
            highlights: [
                "Facilitated 5 batches of Machine Learning programs (3 intermediate, 2 advanced) with weekly live mentoring in deep learning, model evaluation, feature engineering, and MLOps deployment, reaching 100+ participants across all batches, including university lecturers, postgraduate students, and industry professionals, across 80+ live sessions.",
                "Guided participants in building end-to-end ML solutions from data preprocessing to deployment, with 60+ participant projects successfully deployed.",
            ],
        },
    ] as readonly CvExperience[],
    education: [
        {
            institution: "Politeknik Negeri Malang",
            location: "Malang, Indonesia",
            degree: "Bachelor of Informatics Engineering",
            gpa: "3.88 / 4.00",
            period: "Aug 2022 – Aug 2026",
            highlights: [
                "Final Project: Anomaly Detection for Centrifugal Pump Motor using TimesNet — modeled 2D temporal variations of dual-axis vibration signals using FFT-based period discovery and multi-scale Inception convolutions.",
                "Technical Mentor at Workshop Riset Informatika (WRI) community (2024).",
                "Awardee of Outstanding Student (Mahasiswa Berprestasi) at the Department Level (2023).",
            ],
        },
    ] as readonly CvEducation[],
    organisations: [
        {
            organization: "Workshop Riset Informatika (WRI)",
            location: "Malang, Indonesia",
            role: "Research and Development",
            period: "Jan 2024 – Jan 2025",
            highlights: [
                "Delivered weekly mentorship workshops for 30+ mentees, guiding students through end-to-end software engineering and problem solving.",
                "Developed a tailored multi-platform software development curriculum bridging academic theory and real-world engineering practices.",
            ],
        },
    ] as readonly CvExperience[],
    projects: [
        {
            year: "2026",
            title: "ROAD (Real-Time Industrial Data Acquisition & IIoT Platform)",
            description:
                "Built an Industry 4.0 web platform integrating OPC UA, PLC/SCADA, Node-RED, and Socket.IO for real-time telemetry ingestion, web-based HMI diagram editing, PLC analytics dashboards, and automated threshold alerting.",
        },
        {
            year: "2026",
            title: "Automated Macroeconomic Signal Pipeline",
            description:
                "Built an automated macroeconomic data pipeline processing 100+ time-series datasets from 20+ sources to engineer quantitative market signals and generate automated insights and alerts.",
        },
        {
            year: "2026",
            title: "Mixture-of-Experts TimesNet for Pump Anomaly Detection",
            description:
                "Designed a hard Mixture-of-Experts architecture using a two-stage Gaussian Mixture Model router to assign sensor windows to operating-state-specific TimesNet reconstruction experts, improving anomaly detection stability under varying centrifugal pump conditions.",
            href: "/projects/mixture-of-experts-timesnet",
        },
        {
            year: "2026",
            title: "Real-Time Industrial SPC Monitoring Application",
            description:
                "Developed an application for real-time industrial machine monitoring, integrating machine telemetry for Statistical Process Control (SPC) to monitor process stability and improve production quality.",
            href: "/projects/condition-monitoring-platform",
        },
        {
            year: "2026",
            title: "Predictive Maintenance Operations Management System",
            description:
                "Developed an operational management system for predictive maintenance checksheets, equipment asset tracking, inspection audits, and statistical analytics for manual field inspections.",
        },
        {
            year: "2026",
            title: "FMCG Landing Delivery Prediction",
            description:
                "Developed a machine learning solution to analyze and predict delivery landing outcomes, supporting more efficient delivery planning, operational monitoring, and logistics decision-making for the FMCG industry.",
        },
        {
            year: "2026",
            title: "Telecom Billing Cash-Inflow Forecasting Pipeline",
            description:
                "Developed an LSTM forecasting pipeline over five years of telecom billing data across business segments, product categories, and recurring/OTC transactions using lag and rolling-window features, seasonality indicators, outlier treatment, train-only scaling, and hyperparameter optimization.",
        },
        {
            year: "2025",
            title: "Electricity Load Forecasting — PLN Sumbawa",
            description:
                "Developed and evaluated LSTM, Bidirectional LSTM, and attention-based forecasting models with Genetic Algorithm optimization on historical shrimp-farm electricity consumption and weather data for PLN Sumbawa distribution planning and sales forecasting.",
            href: "/projects/electricity-load-forecasting-pln-sumbawa",
        },
        {
            year: "2024",
            title: "Face-Shape Detection & Styling Recommendation Service",
            description:
                "Developed a face-shape detection and personalized hairstyle and accessory recommendation system for men and women, integrated with a Django backend and deployed on Microsoft Azure.",
        },
        {
            year: "2024",
            title: "Community Administration Data Platform",
            description:
                "Developed a Laravel-based web application for RW administration providing structured CRUD management for resident, household, and administrative community datasets.",
        },
    ] as readonly CvProject[],
    skills: [
        {
            category: "Programming",
            items: ["Python", "TypeScript", "Golang", "Rust", "PHP", "Java", "SQL"],
        },
        {
            category: "OT/IT & Industrial IoT",
            items: [
                "OPC UA",
                "Kepware",
                "PLC Integration",
                "Modbus",
                "SCADA",
                "CCP Monitoring",
                "Realtime Telemetry & Alerting",
            ],
        },
        {
            category: "Tech Stack",
            items: [
                "Angular",
                "React",
                "NodeJS",
                "Express",
                "Elysia",
                "Bun",
                "Socket.IO",
                "Django",
                "FastAPI",
                "Laravel",
                "Tauri",
                "Gin",
            ],
        },
        {
            category: "Machine Learning",
            items: ["PyTorch", "TensorFlow", "scikit-learn", "SciPy"],
        },
        {
            category: "Data & Databases",
            items: [
                "pandas",
                "NumPy",
                "Apache Spark",
                "MySQL",
                "SQL Server",
                "PostgreSQL",
                "SQLite",
            ],
        },
        {
            category: "Deployment",
            items: ["Docker", "MLflow", "FastAPI", "Streamlit", "Azure", "AWS", "Cloudflare"],
        },
    ] as readonly CvSkillGroup[],
    certifications: [
        {
            year: "2024",
            title: "Machine Learning Operations (MLOps)",
            issuer: "Dicoding Indonesia",
        },
        {
            year: "2023",
            title: "Machine Learning Specialization",
            issuer: "DeepLearning.AI",
        },
        {
            year: "2022",
            title: "Machine Learning Developer",
            issuer: "Ministry of Communication and Informatics",
        },
    ] as readonly CvCredential[],
    achievements: [
        {
            year: "2024",
            title: "2nd Place, Business Plan Competition — Informatics Department",
            detail: "Led a team in developing and presenting a business plan that placed 2nd in an internal competition.",
        },
        {
            year: "2022",
            title: "Top 5, App Innovation — Informatics Department",
            detail: "Developed a mobile application helping students improve learning progress using self-regulated learning techniques.",
        },
    ] as readonly CvCredential[],
} as const;

export function buildPlainTextCv(): string {
    const lines: string[] = [
        cv.name.toUpperCase(),
        cv.role,
        `${cv.location} | ${cv.email} | ${cv.linkedin} | ${cv.github} | ${cv.website}`,
        "",
        "SUMMARY",
        cv.summary,
        "",
        "WORK EXPERIENCE",
    ];

    for (const item of cv.experience) {
        lines.push(`${item.role} — ${item.organization} (${item.location}) | ${item.period}`);
        for (const bullet of item.highlights) lines.push(`- ${bullet}`);
        lines.push("");
    }

    lines.push("EDUCATION");
    for (const edu of cv.education) {
        lines.push(
            `${edu.degree}, GPA ${edu.gpa} — ${edu.institution} (${edu.location}) | ${edu.period}`,
        );
        for (const bullet of edu.highlights) lines.push(`- ${bullet}`);
        lines.push("");
    }

    lines.push("TECHNICAL SKILLS");
    for (const group of cv.skills) {
        lines.push(`${group.category}: ${group.items.join(", ")}`);
    }
    lines.push("");

    lines.push("PROJECTS");
    for (const project of cv.projects) {
        lines.push(`- ${project.title} (${project.year}): ${project.description}`);
    }
    lines.push("");

    lines.push("ORGANISATIONAL EXPERIENCE");
    for (const org of cv.organisations) {
        lines.push(`${org.role} — ${org.organization} (${org.location}) | ${org.period}`);
        for (const bullet of org.highlights) lines.push(`- ${bullet}`);
        lines.push("");
    }

    lines.push("CERTIFICATIONS");
    for (const cert of cv.certifications) {
        lines.push(`- ${cert.title} — ${cert.issuer} (${cert.year})`);
    }
    lines.push("");

    lines.push("ACHIEVEMENTS");
    for (const ach of cv.achievements) {
        lines.push(`- ${ach.title} (${ach.year}): ${ach.detail}`);
    }

    return lines.join("\n").trim();
}
