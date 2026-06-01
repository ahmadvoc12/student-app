# Health Record App

The Health Record App is a prototype application designed to experiment with secure access and management of sensitive health data using a user-centric and privacy-preserving architecture.

This application serves as a testing environment to evaluate how personal health records can be accessed, stored, and controlled by users without relying on centralized data ownership.

---

## Core Principles

User-Owned Data
All health records are stored in the user’s Solid Pod, ensuring that users retain full ownership and control over their sensitive information.

Consent-Based Access
The application accesses health data only after explicit user authorization, following Solid’s Web Access Control (WAC) and OIDC-based authentication.

Sensitive Data Handling
The app is intentionally designed to work with sensitive personal data (e.g., health records) in a controlled testing scope, focusing on:

Data privacy

Access transparency

Minimal data exposure

Decentralized Architecture
No health data is permanently stored on the application server.
The server acts only as a client and processor, not a data owner.

---

## Purpose of the Application

This application is not intended for production medical use, but rather for:

Testing secure data access models

Exploring privacy-by-design principles

Evaluating Solid Pods for sensitive-domain applications

Research and academic experimentation

---

### Documentation

this element using template horizon ai free template. You can read more about the <a href="https://horizon-ui.com/docs-ai-template/docs/introduction?ref=readme-horizon-ai-template-free" target="_blank">documentation here.</a>

### Quick Start

Install Health-Record running either of the following:

- Install NodeJS LTS from [NodeJs Official Page]

Clone the repository with the following command:

```bash
git clone https://github.com/ahmadvoc12/project-personal-agent-repo
```

Run in the terminal this command:

```bash
npm install
```

Then run this command to start your local server

```bash
npm run build
```

To running in your local server using

```bash
npm start
```

to create local environment you can modified your own server
# --- App base URL (for Next.js, e.g. http://localhost:3000) ---
NEXT_PUBLIC_APP_URL=

# --- Solid OIDC Issuer (your provider) ---
NEXT_PUBLIC_SOLID_OIDC_ISSUER=

# Optional: default login issuer shown in UI
NEXT_PUBLIC_DEFAULT_IDP=




