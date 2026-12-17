export interface SampleAssignment {
  id: string;
  title: string;
  subject: string;
  description: string;
  content: string;
}

export const SAMPLE_ASSIGNMENTS: SampleAssignment[] = [
  {
    id: 'definite-integral',
    title: 'Definite Integral with π & θ',
    subject: 'Calculus II',
    description: 'Typical ChatGPT / Gemini math output with \\[...\\], integrals, fractions, π, θ, and powers.',
    content: `### Problem 1: Evaluate the Definite Integral

Evaluate the following trigonometric integral:

\\[
I = \\int_{0}^{\\pi} \\left( \\sin(\\theta) + \\frac{1}{2}\\cos(2\\theta) \\right) d\\theta
\\]

**Step 1: Split into two standard integrals**

We separate the integrand using linearity of integration:

\\[
I = \\int_{0}^{\\pi} \\sin(\\theta)\\, d\\theta + \\frac{1}{2} \\int_{0}^{\\pi} \\cos(2\\theta)\\, d\\theta
\\]

**Step 2: Find each antiderivative**

Using \\(\\int \\sin(\\theta)\\, d\\theta = -\\cos(\\theta)\\) and \\(\\int \\cos(2\\theta)\\, d\\theta = \\frac{\\sin(2\\theta)}{2}\\):

\\[
I = \\left[ -\\cos(\\theta) \\right]_{0}^{\\pi} + \\frac{1}{2} \\left[ \\frac{\\sin(2\\theta)}{2} \\right]_{0}^{\\pi}
\\]

**Step 3: Apply upper and lower limits**

Substitute \\(\\theta = \\pi\\) and \\(\\theta = 0\\):

\\[
I = (-\\cos(\\pi) + \\cos(0)) + \\frac{1}{4}(\\sin(2\\pi) - \\sin(0))
\\]

Since \\(\\cos(\\pi) = -1\\), \\(\\cos(0) = 1\\), and \\(\\sin(2\\pi) = 0\\):

\\[
I = (1 + 1) + \\frac{1}{4}(0 - 0) = \\boxed{2}
\\]

Therefore, the value of the definite integral is \\(I = 2\\).`,
  },
  {
    id: 'quadratic-roots',
    title: 'Quadratic Equation & Square Roots',
    subject: 'Algebra',
    description: 'Uses fractions, square roots, ± symbol, superscripts, and subscripts.',
    content: `### Question 2: Solve Using the Quadratic Formula

Find the roots of the quadratic equation \\(2x^2 - 5x - 3 = 0\\).

**Solution:**

Comparing with the standard form \\(ax^2 + bx + c = 0\\), we identify:
- \\(a = 2\\), \\(b = -5\\), and \\(c = -3\\).

The quadratic formula is given by:

$$
x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}
$$

**Step 1: Compute the discriminant \\(\\Delta\\)**

$$
\\Delta = (-5)^2 - 4(2)(-3) = 25 + 24 = 49
$$

**Step 2: Substitute into the formula**

$$
x = \\frac{5 \\pm \\sqrt{49}}{2(2)} = \\frac{5 \\pm 7}{4}
$$

Hence the two roots are:

$$
x_1 = \\frac{5 + 7}{4} = 3, \\quad x_2 = \\frac{5 - 7}{4} = -\\frac{1}{2}
$$

**Final Answer:** \\(\\boxed{x_1 = 3,\\; x_2 = -\\frac{1}{2}}\\)`,
  },
  {
    id: 'series-limit',
    title: 'Summation, Limits & Partial Derivatives',
    subject: 'Engineering Math',
    description: 'Showcases ∑ summation, lim, ∞, fractions, curly braces, and Greek symbols.',
    content: `### Problem 3: Geometric Series & Limit Evaluation

Show that the infinite geometric series converges for \\(|r| < 1\\):

\\[
S = \\sum_{n=0}^{\\infty} a r^n = \\frac{a}{1 - r}
\\]

**Proof:**

Let the \\(k\\)-th partial sum be \\(S_k\\):

\\[
S_k = a + ar + ar^2 + ... + ar^{k-1} = \\frac{a(1 - r^k)}{1 - r}
\\]

Taking the limit as \\(k \\to \\infty\\), since \\(|r| < 1\\) implies \\(\\lim_{k \\to \\infty} r^k = 0\\):

\\[
S = \\lim_{k \\to \\infty} S_k = \\frac{a(1 - 0)}{1 - r} = \\boxed{\\frac{a}{1 - r}}
\\]

For \\(a = 3\\) and \\(r = \\frac{1}{3}\\), we get \\(S = \\frac{3}{1 - \\frac{1}{3}} = \\frac{9}{2} = 4.5\\).`,
  },
];
