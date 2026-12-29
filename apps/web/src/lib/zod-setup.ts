import { z } from 'zod';

// Zod speeds up validation with generated code. The content security policy blocks that, and the
// browser would report the attempt as an error. main.tsx imports this file before any schema.
z.config({ jitless: true });
