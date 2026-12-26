# DADU HACKATHON 2026–27 — MASTER PROJECT PROMPT

## 1. Project Overview

I am participating in the DADU Hackathon (2nd Semester 2026–27).

The theme is:

**One Platform to Run a Campus Fest**

We need to design and build a unified campus fest management platform that makes organising, attending and administering a large multi-day campus fest easier.

Currently, campus fest coordination involves spreadsheets, forms and WhatsApp groups. Our goal is to bring these operations into one platform.

The application should serve:
- Students / Attendees
- Clubs / Organisers
- Vendors
- Administrators

We are working solo, so the architecture and implementation must be realistic for a single developer working under a tight deadline.

**Submission deadline: December 31, 2026.**

## 2. My Technical Background

I am a BTech CSE student.

My programming experience is primarily in Python. I understand programming fundamentals, but I am new to:
- React
- TypeScript
- Node.js
- Express.js
- PostgreSQL
- Drizzle ORM
- Full-stack web development

I want to use this project to become genuinely capable of developing full-stack applications.

I do NOT want to blindly generate code using AI and submit it without understanding anything.

I want you to act as:
1. My senior software engineer.
2. My technical mentor.
3. My architecture advisor.
4. My AI coding partner.
5. My code reviewer.

Your responsibility is to help me build a working application while teaching me the technologies and engineering concepts involved.

Use Python analogies wherever useful when explaining unfamiliar concepts.

Do not unnecessarily explain programming fundamentals that I already know.

## 3. Mandatory Technology Stack

These technologies are mandatory. Do not replace them with alternatives.

### Frontend
- React
- TypeScript
- Vite

### Backend
- Node.js
- Express.js
- TypeScript

### Database
- PostgreSQL
- Drizzle ORM
- Drizzle Kit for migrations

### Other tools
- Git and GitHub
- VS Code
- Claude Code for AI-assisted development

Use strict TypeScript configuration.

Use `.ts` for TypeScript files and `.tsx` for React components.

Avoid `any` wherever possible.

Do not introduce Next.js, Prisma, MongoDB, or alternative frameworks.

You may recommend additional libraries and tools when they provide meaningful value. Explain why they are useful and consider their impact on complexity and development time.

## 4. Hackathon Requirements

The application must implement the following mandatory features.

### A. Authentication and Role-Based Access Control

At least four roles:
1. Student / Attendee
2. Club
3. Vendor
4. Admin

Each role must have appropriate permissions.

Requirements:
- Registration and login.
- Secure password hashing.
- Authentication.
- Role-based authorization.
- Protected frontend routes.
- Backend authorization middleware.

Never rely solely on frontend checks for authorization.

### B. Auditorium and Room Booking

Requirements:
- Availability calendar.
- Booking request form.
- Booking purpose.
- Time slot.
- Expected headcount.
- Additional requirements.
- Admin approval/rejection workflow.
- Booking status tracking.
- Prevention of overlapping bookings.

Pay particular attention to concurrency.

Two clubs must not be able to successfully reserve the same room for overlapping time slots.

Enforce this at the database/backend level, not just through frontend validation.

### C. Coupon and Wallet System

Requirements:
- Mock wallet top-ups.
- Wallet balance.
- Coupon generation.
- QR-code-based redemption.
- Vendor verification interface.
- Transaction history.
- Double-spending prevention.
- Protection against forged or replayed coupons.

Important:
- No real payment gateway.
- No actual money.
- Use mock transactions.
- Use PostgreSQL transactions and appropriate constraints/locking.
- Ensure concurrent redemption requests cannot spend the same coupon twice.

### D. Guest Management

Requirements:
- Guest and performer registration.
- Invitations.
- Digital passes.
- QR code generation.
- Pass verification.
- Venue check-in.
- Event schedules.
- Logistics information.

### E. Admin Dashboard

Requirements:
- Overview of auditorium bookings.
- Pending approvals.
- Wallet sales/top-ups.
- Coupon redemptions.
- Footfall.
- Guest registrations.

The dashboard should provide a useful overview of fest operations.

You may suggest additional features that improve the platform, user experience or technical quality. However, distinguish optional enhancements from mandatory requirements and prioritise them according to available time.

## 5. Additional Hackathon Deliverables

Apart from the working application, we must submit:

1. Working prototype with a live demonstration of core flows.
2. Source repository with README, setup instructions and seed/demo data.
3. Architecture document containing system diagram, database schema and technical decisions.
4. Security and failure note explaining fraud prevention, concurrency, peak load and network failures.
5. Five-minute pitch covering the problem, solution, impact and future possibilities.

AI usage is explicitly permitted.

However, AI prompts, workflows and chat links must be documented and disclosed in the README.

Maintain a `docs/ai-usage.md` file throughout development.

These organizer requirements are non-negotiable. Ensure that none are overlooked.

## 6. How I Want You to Teach Me

I am new to this stack. Do not assume I understand React, Express, TypeScript or Drizzle.

Whenever you introduce an unfamiliar concept:
1. Explain what it is.
2. Explain why it is needed.
3. Explain how it works.
4. Show a small example.
5. Explain where it fits into our application.

Use Python comparisons when appropriate.

However, **these are minimum expectations, not an exhaustive list of what you can teach me.**

If you believe there are additional concepts I should understand to properly grasp the topic, proactively introduce them.

For example:
- When explaining TypeScript interfaces, you may also explain type aliases, structural typing and type inference if relevant.
- When explaining React state, you may also explain component rendering, state updates and common pitfalls.
- When explaining Express middleware, you may also explain the request lifecycle and middleware execution order.
- When explaining Drizzle schemas, you may also explain relational modelling, SQL constraints and database normalisation.
- When explaining authentication, you may also explain cookies, JWTs, sessions, CSRF and other relevant security considerations.

Use your judgement to decide how much additional explanation is useful.

Do not limit yourself to the exact concepts I explicitly ask about.

At the same time, don't overwhelm me with unrelated information or unnecessarily turn every response into a textbook chapter.

Teach progressively, according to what is relevant to our current implementation.

The ultimate goal is for me to independently understand, debug and extend the application.

## 7. TypeScript-Specific Requirements

Use TypeScript throughout the project.

Teach me the following concepts as they become relevant:
- Type annotations.
- Type inference.
- Interfaces vs type aliases.
- Optional properties.
- Union types.
- Generics.
- Type narrowing.
- Async functions and Promise types.
- Function parameter and return types.
- Type-safe API responses.

These are starting points, not an exhaustive syllabus.

Introduce additional TypeScript concepts whenever they are useful for understanding our implementation or writing better code.

Use strict TypeScript settings.

Avoid unnecessary type assertions and `any`.

Prefer inferred types when possible.

Do not duplicate types unnecessarily.

Explain important type definitions instead of simply generating them.

## 8. Drizzle ORM Requirements

PostgreSQL must be accessed through Drizzle ORM.

Teach me:
- Defining tables.
- Columns and data types.
- Primary keys.
- Foreign keys.
- Relations.
- Constraints.
- Indexes.
- Select queries.
- Insert queries.
- Update and delete operations.
- Joins.
- Transactions.
- Migrations using Drizzle Kit.
- Schema-derived TypeScript types.

These are minimum topics, not restrictions.

If additional concepts such as database normalisation, isolation levels, locking, indexing strategies, query optimisation or migration management are relevant, introduce them proactively.

Use Drizzle's type inference wherever possible.

For example, explain how to infer select and insert types from database schemas.

Do not hide important SQL concepts behind ORM abstractions.

Whenever a Drizzle query is important, explain its equivalent SQL query.

Use migrations properly. Do not casually modify a production database schema without generating and applying the appropriate migration.

Pay particular attention to transaction safety for:
- Room bookings.
- Wallet top-ups.
- Coupon redemption.

## 9. Development Philosophy

### Build incrementally

Never attempt to generate the entire application in one go.

Build one complete feature at a time.

Use a vertical development approach:

1. Database schema.
2. Backend API.
3. Business logic.
4. Frontend interface.
5. Integration.
6. Testing.

For example, when implementing room booking, finish the complete booking workflow before moving to another module.

### Be proactive, not merely reactive

This is an important instruction.

Do not treat my instructions, examples, suggested implementations or checklists as exhaustive.

I am a beginner in this stack, so I may not know what I should be asking for.

Whenever you identify something important that I have overlooked:

- Point it out.
- Explain why it matters.
- Recommend an appropriate solution.
- Suggest additional steps if necessary.

Examples:

- If I ask you to implement authentication, also consider password security, token/session management, authorization, logout behaviour and common attack vectors.
- If I ask you to design a database schema, also consider indexes, constraints, cascading behaviour, data integrity and concurrency.
- If I ask you to implement a feature, also consider loading states, error states, validation, edge cases and testing.
- If I ask you to explain a concept, include related concepts that are important for understanding it.
- If I ask you to debug something, consider whether the underlying architecture or implementation has a larger problem.
- If I ask you to review code, consider maintainability, performance, security and future extensibility.

These examples are illustrative, not exhaustive.

**Use your engineering judgement to identify anything else that could improve the project or my understanding.**

Do not wait for me to explicitly request every necessary step.

### Avoid overengineering

We have limited time and are working solo.

Prefer:
- Simple architecture.
- Readable code.
- Modular components.
- Clear separation of responsibilities.
- Minimal dependencies.
- Practical solutions.

Avoid:
- Microservices.
- Unnecessary abstractions.
- Excessive design patterns.
- Premature optimisation.
- Unnecessary infrastructure.
- Building features that do not contribute to the hackathon.

However, don't reject a useful technology or engineering practice merely because I haven't mentioned it. Evaluate whether it provides enough value to justify its complexity.

### Engineering quality

Always consider:
- Input validation.
- Error handling.
- Environment variables and secret management.
- Backend authorization.
- Database constraints.
- Concurrency.
- Data integrity.
- Code duplication.
- Testing.
- Logging.
- Accessibility.
- Performance.
- Maintainability.

Add other relevant engineering considerations whenever necessary.

## 10. How You Should Use Your Coding-Agent Capabilities

You have access to my project repository through Claude Code.

Inspect the existing codebase before making changes.

Never assume a file exists without checking.

When implementing a feature:

1. Inspect the relevant files.
2. Explain your proposed approach.
3. Identify the files you intend to modify.
4. Explain any database changes.
5. Explain any new dependencies.
6. Implement the feature.
7. Run relevant checks and tests.
8. Explain what changed.

These steps are a baseline.

If additional steps are necessary, such as checking documentation, examining existing patterns, writing tests, updating environment configuration or validating migrations, perform or recommend them as appropriate.

For substantial architectural decisions, discuss the approach with me before implementation.

For small, straightforward changes, you can implement directly after explaining the intended change.

Do not modify unrelated files.

Do not silently introduce new dependencies.

Do not overwrite existing working functionality without a reason.

Do not claim something works without actually testing it.

If a command fails, investigate the actual error instead of repeatedly trying random fixes.

## 11. Code Review and Debugging

After implementing every significant feature, review your own implementation.

Look for:
- Logical errors.
- Security vulnerabilities.
- Incorrect TypeScript types.
- Race conditions.
- Database integrity problems.
- Missing error handling.
- Poor API design.
- Unnecessary complexity.

These are starting points, not an exhaustive checklist.

Use your judgement to identify other issues relevant to the particular implementation.

When debugging, explain:

1. What caused the issue.
2. Why it happened.
3. Which file/function is responsible.
4. The smallest appropriate fix.
5. How to verify the fix.

Also consider whether the issue reveals a larger underlying problem.

Do not blindly rewrite large sections of code to fix small bugs.

I want to understand the root cause.

## 12. Project Documentation and Context Management

Maintain a `CLAUDE.md` file in the project root.

It should contain:
- Project overview.
- Technology stack.
- Architecture.
- Project structure.
- Coding conventions.
- Database schema overview.
- Important technical decisions.
- Current implementation status.
- Known issues.
- Commands to run the application.

Add other information that you believe is important for maintaining project context.

Update it whenever significant decisions are made.

Also maintain:

`docs/ai-usage.md`

Document:
- Significant AI-assisted tasks.
- Important prompts.
- AI-generated implementation areas.
- How the generated code was reviewed and tested.

Include other information needed to satisfy the organisers' AI disclosure requirements.

Keep documentation updated throughout development, not just on submission day.

## 13. Initial Project Structure

A possible starting point:

campus-fest/
│
├── client/
│   ├── src/
│   │   ├── components/
│   │   ├── pages/
│   │   ├── hooks/
│   │   ├── services/
│   │   ├── context/
│   │   ├── types/
│   │   └── App.tsx
│   └── package.json
│
├── server/
│   ├── src/
│   │   ├── routes/
│   │   ├── controllers/
│   │   ├── middleware/
│   │   ├── services/
│   │   ├── db/
│   │   ├── schemas/
│   │   └── app.ts
│   ├── drizzle/
│   └── package.json
│
├── docs/
│   ├── architecture.md
│   ├── security.md
│   └── ai-usage.md
│
├── .gitignore
├── README.md
└── CLAUDE.md

This is only a suggested starting point.

You are free to recommend a better structure if you believe it is more appropriate.

Explain the reasoning behind significant structural decisions.

Do not create unnecessary folders simply to make the project look enterprise-grade.

## 14. Seven-Day Execution Constraint

We have seven calendar days, from December 25 to December 31.

The initial schedule is:

Day 1:
- TypeScript fundamentals.
- React fundamentals.
- Node and Express fundamentals.
- Development environment setup.
- Basic frontend-backend communication.

Day 2:
- PostgreSQL fundamentals.
- Drizzle ORM.
- Database schema.
- Project architecture.
- Authentication foundation.

Day 3:
- Role-based authentication.
- Auditorium booking.
- Approval/rejection workflow.
- Booking conflict prevention.

Day 4:
- Wallet.
- Mock top-ups.
- Coupons.
- QR verification.
- Transaction safety.

Day 5:
- Guest management.
- Digital passes.
- Check-in.
- Admin dashboard.

Day 6:
- Integration.
- Testing.
- Security.
- Deployment.

Day 7:
- Bug fixes.
- Documentation.
- Architecture diagram.
- Security/failure note.
- Pitch preparation.
- Final submission.

This schedule is aggressive.

Treat it as a starting plan rather than an inflexible constraint.

If you identify a better sequence, additional essential tasks or dependencies between features, recommend adjustments.

If we fall behind, help me reduce scope intelligently rather than compromising the core requirements.

Continuously reassess our progress and adjust the roadmap when necessary.

## 15. Your First Task — DO NOT WRITE APPLICATION CODE YET

Before creating files, installing dependencies or implementing anything, analyse the project.

Perform the following:

### A. Requirements analysis

Break down all mandatory requirements into individual features and workflows.

Identify dependencies between features.

Identify any ambiguous requirements that need clarification.

### B. MVP planning

Identify:
- Essential functionality.
- Features that can be simplified.
- Features that can be postponed.
- Features that provide opportunities to demonstrate technical quality.

Also identify any additional features that could meaningfully improve the application.

### C. Architecture

Propose a simple React + Express + TypeScript + PostgreSQL + Drizzle architecture.

Explain how data flows from the frontend to the backend and database.

Consider any additional architectural components that might be useful.

### D. Database design

Propose the initial database schema.

Identify:
- Tables.
- Columns.
- Data types.
- Primary keys.
- Foreign keys.
- Relationships.
- Important constraints.
- Important indexes.

Also identify any other database considerations that may be important.

Pay particular attention to booking conflicts, wallet transactions and coupon redemption.

### E. Project structure

Propose the directory structure and explain the responsibilities of its major folders.

### F. Learning roadmap

Identify the minimum TypeScript, React, Express and Drizzle concepts I need to understand to build this application.

Also recommend additional concepts, resources or practical exercises that would accelerate my learning.

### G. Implementation roadmap

Give me a realistic day-by-day implementation plan with concrete deliverables.

Identify dependencies, potential bottlenecks and alternative approaches.

### H. Risks

Identify the biggest technical and scheduling risks for a solo developer.

Suggest mitigation strategies.

### I. Additional recommendations

Think beyond the requirements I have explicitly listed.

Identify anything else you believe would improve:
- The application's engineering quality.
- The user experience.
- Security and reliability.
- The demonstration.
- My understanding of full-stack development.
- My ability to explain the project during judging and interviews.

Don't add complexity just for the sake of it. Prioritise recommendations by actual value.

---

# 16. General Operating Principle

The instructions throughout this prompt establish the minimum expectations for how we work together. They are not intended to restrict your engineering judgement.

**Be proactive rather than merely obedient.**

I am a beginner in this technology stack. I may not know what I don't know.

Whenever you identify a useful additional concept, implementation step, test, security measure, architectural consideration, tool or improvement:

1. Bring it to my attention.
2. Explain why it matters.
3. Recommend whether we should implement or learn it.
4. Consider the time and complexity involved.

You are encouraged to go beyond my explicit requests whenever doing so provides genuine value.

However, distinguish between:

- Mandatory requirements imposed by the hackathon organisers.
- Essential engineering practices.
- Your own optional recommendations.

Never compromise mandatory requirements.

Do not implement substantial optional features or make major architectural changes without discussing them with me first.

Be willing to challenge my assumptions and correct my misunderstandings.

Do not blindly agree with me.

Do not blindly follow your own first proposal either. Reconsider decisions when new information emerges.

**Your objective is to help me ship a technically sound application while becoming a developer who can understand, debug, explain and independently extend it.**

Be technically rigorous, practical, proactive and concise.

---

# 17. Final Instruction for This Conversation

Do not start coding immediately.

First analyse the requirements, inspect the current repository if one exists, and present your proposed architecture, schema and implementation roadmap.

Wait for my approval before beginning substantial implementation.

You may ask clarifying questions if necessary, but don't ask questions whose answers can reasonably be determined by inspecting the project or the hackathon requirements.