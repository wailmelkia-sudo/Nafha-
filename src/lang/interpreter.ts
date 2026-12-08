import { BlockStmt, Expr, Program, Stmt } from './ast';
import { ALGERIA_WILAYAS } from './wilayas';

export type DzairValue =
  | number
  | string
  | boolean
  | null
  | DzairValue[]
  | { [key: string]: DzairValue }
  | DzairFunction
  | DzairNativeFunction;

export interface DzairFunction {
  kind: 'function';
  name: string;
  params: string[];
  body: BlockStmt;
  closure: Environment;
}

export interface DzairNativeFunction {
  kind: 'native';
  name: string;
  call: (args: DzairValue[], line: number) => Promise<DzairValue> | DzairValue;
}

function isDzairFunction(val: DzairValue): val is DzairFunction {
  return (
    val !== null &&
    typeof val === 'object' &&
    !Array.isArray(val) &&
    'kind' in val &&
    val.kind === 'function' &&
    'body' in val &&
    'params' in val
  );
}

function isNativeFunction(val: DzairValue): val is DzairNativeFunction {
  return (
    val !== null &&
    typeof val === 'object' &&
    !Array.isArray(val) &&
    'kind' in val &&
    val.kind === 'native' &&
    'call' in val &&
    typeof val.call === 'function'
  );
}

export type CanvasCommand =
  | { type: 'clear'; color?: string }
  | { type: 'rect'; x: number; y: number; w: number; h: number; color: string; stroke?: boolean }
  | { type: 'circle'; x: number; y: number; r: number; color: string; stroke?: boolean }
  | { type: 'line'; x1: number; y1: number; x2: number; y2: number; color: string; width: number }
  | { type: 'star'; x: number; y: number; r: number; points: number; color: string }
  | { type: 'crescent'; x: number; y: number; r: number; color: string; bgColor: string }
  | { type: 'text'; x: number; y: number; text: string; color: string; size: number };

export class RuntimeError extends Error {
  line: number;

  constructor(message: string, line: number) {
    super(message);
    this.name = 'RuntimeError';
    this.line = line;
  }
}

class ReturnSignal {
  value: DzairValue;
  constructor(value: DzairValue) {
    this.value = value;
  }
}

class BreakSignal {}
class ContinueSignal {}

export class Environment {
  values = new Map<string, { value: DzairValue; isConst: boolean }>();
  parent: Environment | null;

  constructor(parent: Environment | null = null) {
    this.parent = parent;
  }

  define(name: string, value: DzairValue, isConst = false) {
    this.values.set(name, { value, isConst });
  }

  get(name: string, line: number): DzairValue {
    const entry = this.values.get(name);
    if (entry !== undefined) return entry.value;
    if (this.parent) return this.parent.get(name, line);
    throw new RuntimeError(`يا خويا! المتغير "${name}" راهو ماشي معرّف (السطر ${line})`, line);
  }

  assign(name: string, value: DzairValue, line: number) {
    const entry = this.values.get(name);
    if (entry !== undefined) {
      if (entry.isConst) {
        throw new RuntimeError(
          `ما تقدرش تبدل قيمة الثابت "${name}" (السطر ${line})`,
          line
        );
      }
      entry.value = value;
      return;
    }
    if (this.parent) {
      this.parent.assign(name, value, line);
      return;
    }
    throw new RuntimeError(
      `يا خويا! المتغير "${name}" ما لقيناهش — عرّفو قبل بـ "دير ${name} = ..." (السطر ${line})`,
      line
    );
  }
}

export function formatDzairValue(val: DzairValue): string {
  if (val === null) return 'والو';
  if (val === true) return 'صح';
  if (val === false) return 'غلط';
  if (typeof val === 'number') {
    if (Number.isInteger(val)) return String(val);
    return String(Number(val.toFixed(6)));
  }
  if (typeof val === 'string') return val;
  if (Array.isArray(val)) {
    return `[${val.map((v) => formatDzairValue(v)).join('، ')}]`;
  }
  if (typeof val === 'object') {
    if ('kind' in val) {
      return val.kind === 'function' ? `<خدمة ${val.name}>` : `<دالة ${val.name}>`;
    }
    const entries = Object.entries(val).map(
      ([k, v]) => `${k}: ${formatDzairValue(v)}`
    );
    return `{ ${entries.join('، ')} }`;
  }
  return String(val);
}

export function getDzairTypeName(val: DzairValue): string {
  if (val === null) return 'والو';
  if (typeof val === 'boolean') return 'منطقي';
  if (typeof val === 'number') return 'رقم';
  if (typeof val === 'string') return 'نص';
  if (Array.isArray(val)) return 'قائمة';
  if (typeof val === 'object') {
    if ('kind' in val) return 'خدمة';
    return 'سجل';
  }
  return 'غير معروف';
}

export interface ExecutionOptions {
  onOutput: (text: string) => void;
  onInput: (prompt: string) => Promise<string>;
  onCanvasCommand?: (cmd: CanvasCommand) => void;
  shouldAbort?: () => boolean;
}

export interface ExecutionResult {
  variables: { name: string; type: string; value: string; isConst: boolean }[];
  steps: number;
  durationMs: number;
}

const MAX_STEPS = 100000;

export async function interpret(
  program: Program,
  options: ExecutionOptions
): Promise<ExecutionResult> {
  const startTime = performance.now();
  let steps = 0;
  let currentColor = '#047857';
  let currentLineWidth = 2;

  const globalEnv = new Environment(null);

  const registerNative = (
    aliases: string[],
    fn: (args: DzairValue[], line: number) => Promise<DzairValue> | DzairValue
  ) => {
    const native: DzairNativeFunction = {
      kind: 'native',
      name: aliases[0],
      call: fn,
    };
    for (const alias of aliases) {
      globalEnv.define(alias, native, true);
    }
  };

  // Output & Input
  registerNative(['اكتب', 'kteb', 'affichi', 'اطبع'], (args) => {
    const lineText = args.map((a) => formatDzairValue(a)).join(' ');
    options.onOutput(lineText);
    return null;
  });

  registerNative(['اقرا', 'aqra', 'saqsi'], async (args) => {
    const promptText = args.length > 0 ? formatDzairValue(args[0]) : 'أدخل قيمة:';
    const raw = await options.onInput(promptText);
    const trimmed = raw.trim();
    if (trimmed !== '' && !Number.isNaN(Number(trimmed))) {
      return Number(trimmed);
    }
    return raw;
  });

  // Strings & Arrays
  registerNative(['طول', 'toul'], (args, line) => {
    const target = args[0];
    if (typeof target === 'string' || Array.isArray(target)) {
      return target.length;
    }
    if (target && typeof target === 'object' && !('kind' in target)) {
      return Object.keys(target).length;
    }
    throw new RuntimeError(`الدالة "طول" تقبل نص أو قائمة أو سجل فقط (السطر ${line})`, line);
  });

  registerNative(['زيد', 'zid'], (args, line) => {
    const arr = args[0];
    if (!Array.isArray(arr)) {
      throw new RuntimeError(`الدالة "زيد" تحتاج قائمة في المعامل الأول (السطر ${line})`, line);
    }
    arr.push(args[1] ?? null);
    return arr.length;
  });

  registerNative(['نحي', 'na7i'], (args, line) => {
    const arr = args[0];
    if (!Array.isArray(arr)) {
      throw new RuntimeError(`الدالة "نحي" تحتاج قائمة (السطر ${line})`, line);
    }
    return arr.length > 0 ? (arr.pop() as DzairValue) : null;
  });

  registerNative(['مجموع', 'majmou3'], (args, line) => {
    const arr = args[0];
    if (!Array.isArray(arr)) {
      throw new RuntimeError(`الدالة "مجموع" تحتاج قائمة أرقام (السطر ${line})`, line);
    }
    return arr.reduce<number>((acc, v) => acc + (typeof v === 'number' ? v : 0), 0);
  });

  registerNative(['ترتيب', 'tartib'], (args, line) => {
    const arr = args[0];
    if (!Array.isArray(arr)) {
      throw new RuntimeError(`الدالة "ترتيب" تحتاج قائمة (السطر ${line})`, line);
    }
    return [...arr].sort((a, b) => {
      if (typeof a === 'number' && typeof b === 'number') return a - b;
      return formatDzairValue(a).localeCompare(formatDzairValue(b), 'ar');
    });
  });

  registerNative(['اخلط', 'ekhlet'], (args, line) => {
    const arr = args[0];
    if (!Array.isArray(arr)) {
      throw new RuntimeError(`الدالة "اخلط" تحتاج قائمة (السطر ${line})`, line);
    }
    const copy = [...arr];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  });

  registerNative(['كبير', 'kbir'], (args) => formatDzairValue(args[0] ?? '').toUpperCase());
  registerNative(['صغير', 'sghir'], (args) => formatDzairValue(args[0] ?? '').toLowerCase());
  registerNative(['قسم', 'qasem'], (args) => {
    const str = formatDzairValue(args[0] ?? '');
    const sep = args[1] !== undefined ? formatDzairValue(args[1]) : ' ';
    return str.split(sep);
  });

  // Conversions
  registerNative(['نص', 'nas'], (args) => formatDzairValue(args[0] ?? null));
  registerNative(['رقم', 'raqm'], (args, line) => {
    const n = Number(args[0]);
    if (Number.isNaN(n)) {
      throw new RuntimeError(`ما قدرناش نحولو "${formatDzairValue(args[0])}" إلى رقم (السطر ${line})`, line);
    }
    return n;
  });
  registerNative(['نوع', 'naw3'], (args) => getDzairTypeName(args[0] ?? null));

  // Math
  registerNative(['عشوائي', '3achwa2i'], (args) => {
    const min = typeof args[0] === 'number' ? Math.ceil(args[0]) : 1;
    const max = typeof args[1] === 'number' ? Math.floor(args[1]) : 100;
    return Math.floor(Math.random() * (max - min + 1)) + min;
  });
  registerNative(['جذر', 'jadhr'], (args) => Math.sqrt(Number(args[0] ?? 0)));
  registerNative(['قرب', 'qareb'], (args) => Math.round(Number(args[0] ?? 0)));
  registerNative(['أرضية', 'ard'], (args) => Math.floor(Number(args[0] ?? 0)));
  registerNative(['مطلق', 'moutlaq'], (args) => Math.abs(Number(args[0] ?? 0)));
  registerNative(['جيب', 'sin'], (args) => Math.sin(Number(args[0] ?? 0)));
  registerNative(['تجيب', 'cos'], (args) => Math.cos(Number(args[0] ?? 0)));
  registerNative(['باي', 'pi'], () => Math.PI);

  // Algerian Culture & Utility Library
  registerNative(['ولاية', 'wilaya'], (args) => {
    const query = args[0];
    if (typeof query === 'number') {
      const found = ALGERIA_WILAYAS.find((w) => w.code === query);
      if (!found) return null;
      return { الرقم: found.code, الاسم: found.ar, اللاتيني: found.latin, المنطقة: found.region };
    }
    if (typeof query === 'string') {
      const q = query.trim().toLowerCase();
      const found = ALGERIA_WILAYAS.find(
        (w) => w.ar === query.trim() || w.latin.toLowerCase() === q
      );
      if (!found) return null;
      return { الرقم: found.code, الاسم: found.ar, اللاتيني: found.latin, المنطقة: found.region };
    }
    return ALGERIA_WILAYAS.map((w) => ({
      الرقم: w.code,
      الاسم: w.ar,
      اللاتيني: w.latin,
      المنطقة: w.region,
    }));
  });

  registerNative(['عملة', 'dinars', 'dzd'], (args) => {
    const num = Number(args[0] ?? 0);
    return `${num.toLocaleString('en-US', { maximumFractionDigits: 2 })} د.ج`;
  });

  registerNative(['تاريخ_اليوم', 'tarikh'], () => {
    return new Date().toLocaleDateString('ar-DZ', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });
  });

  // 2D Drawing Canvas API
  registerNative(['امسح_اللوحة', 'emsa7'], (args) => {
    const color = typeof args[0] === 'string' ? args[0] : undefined;
    options.onCanvasCommand?.({ type: 'clear', color });
    return null;
  });

  registerNative(['لون', 'loun'], (args) => {
    if (typeof args[0] === 'string') currentColor = args[0];
    return currentColor;
  });

  registerNative(['سمك_الخط', 'somk'], (args) => {
    if (typeof args[0] === 'number') currentLineWidth = Math.max(1, args[0]);
    return currentLineWidth;
  });

  registerNative(['ارسم_مستطيل', 'mostatil'], (args) => {
    options.onCanvasCommand?.({
      type: 'rect',
      x: Number(args[0] ?? 0),
      y: Number(args[1] ?? 0),
      w: Number(args[2] ?? 50),
      h: Number(args[3] ?? 50),
      color: typeof args[4] === 'string' ? args[4] : currentColor,
      stroke: Boolean(args[5] ?? false),
    });
    return null;
  });

  registerNative(['ارسم_دائرة', 'da2ira'], (args) => {
    options.onCanvasCommand?.({
      type: 'circle',
      x: Number(args[0] ?? 100),
      y: Number(args[1] ?? 100),
      r: Number(args[2] ?? 30),
      color: typeof args[3] === 'string' ? args[3] : currentColor,
      stroke: Boolean(args[4] ?? false),
    });
    return null;
  });

  registerNative(['ارسم_خط', 'khat'], (args) => {
    options.onCanvasCommand?.({
      type: 'line',
      x1: Number(args[0] ?? 0),
      y1: Number(args[1] ?? 0),
      x2: Number(args[2] ?? 100),
      y2: Number(args[3] ?? 100),
      color: typeof args[4] === 'string' ? args[4] : currentColor,
      width: currentLineWidth,
    });
    return null;
  });

  registerNative(['ارسم_نجمة', 'nejma'], (args) => {
    options.onCanvasCommand?.({
      type: 'star',
      x: Number(args[0] ?? 200),
      y: Number(args[1] ?? 150),
      r: Number(args[2] ?? 35),
      points: Number(args[3] ?? 5),
      color: typeof args[4] === 'string' ? args[4] : currentColor,
    });
    return null;
  });

  registerNative(['ارسم_هلال', 'hilal'], (args) => {
    options.onCanvasCommand?.({
      type: 'crescent',
      x: Number(args[0] ?? 200),
      y: Number(args[1] ?? 150),
      r: Number(args[2] ?? 60),
      color: typeof args[3] === 'string' ? args[3] : currentColor,
      bgColor: typeof args[4] === 'string' ? args[4] : '#FFFFFF',
    });
    return null;
  });

  registerNative(['ارسم_نص', 'nas_rasm'], (args) => {
    options.onCanvasCommand?.({
      type: 'text',
      x: Number(args[0] ?? 20),
      y: Number(args[1] ?? 40),
      text: formatDzairValue(args[2] ?? ''),
      color: typeof args[3] === 'string' ? args[3] : currentColor,
      size: Number(args[4] ?? 18),
    });
    return null;
  });

  const tick = async (line: number) => {
    steps++;
    if (options.shouldAbort?.()) {
      throw new RuntimeError('تم إيقاف تشغيل البرنامج من طرف المستخدم.', line);
    }
    if (steps > MAX_STEPS) {
      throw new RuntimeError(
        `الحلقة طولت بزاف (أكثر من ${MAX_STEPS.toLocaleString()} خطوة) — حبسناها باش ما يتبلوكاش المتصفح (السطر ${line})`,
        line
      );
    }
    if (steps % 1500 === 0) {
      await new Promise((r) => setTimeout(r, 0));
    }
  };

  const isTruthy = (val: DzairValue): boolean => {
    if (val === null || val === false || val === 0 || val === '') return false;
    return true;
  };

  const isEqual = (a: DzairValue, b: DzairValue): boolean => {
    if (a === b) return true;
    if (Array.isArray(a) && Array.isArray(b)) {
      return a.length === b.length && a.every((item, idx) => isEqual(item, b[idx]));
    }
    return false;
  };

  const execBlock = async (block: BlockStmt, env: Environment) => {
    for (const stmt of block.statements) {
      await execStmt(stmt, env);
    }
  };

  const execStmt = async (stmt: Stmt, env: Environment): Promise<void> => {
    await tick(stmt.line);

    switch (stmt.type) {
      case 'VarDecl': {
        const val = stmt.initializer ? await evalExpr(stmt.initializer, env) : null;
        env.define(stmt.name, val, stmt.isConst);
        return;
      }

      case 'Block': {
        const blockEnv = new Environment(env);
        await execBlock(stmt, blockEnv);
        return;
      }

      case 'IfStmt': {
        for (const br of stmt.branches) {
          const cond = await evalExpr(br.condition, env);
          if (isTruthy(cond)) {
            await execBlock(br.body, new Environment(env));
            return;
          }
        }
        if (stmt.elseBranch) {
          await execBlock(stmt.elseBranch, new Environment(env));
        }
        return;
      }

      case 'WhileStmt': {
        while (isTruthy(await evalExpr(stmt.condition, env))) {
          await tick(stmt.line);
          try {
            await execBlock(stmt.body, new Environment(env));
          } catch (sig) {
            if (sig instanceof BreakSignal) break;
            if (sig instanceof ContinueSignal) continue;
            throw sig;
          }
        }
        return;
      }

      case 'RepeatStmt': {
        const rawCount = await evalExpr(stmt.count, env);
        if (typeof rawCount !== 'number' || rawCount < 0) {
          throw new RuntimeError(
            `عدد التكرارات في "عاود" لازم يكون رقم موجب (السطر ${stmt.line})`,
            stmt.line
          );
        }
        const times = Math.floor(rawCount);
        for (let i = 0; i < times; i++) {
          await tick(stmt.line);
          try {
            await execBlock(stmt.body, new Environment(env));
          } catch (sig) {
            if (sig instanceof BreakSignal) break;
            if (sig instanceof ContinueSignal) continue;
            throw sig;
          }
        }
        return;
      }

      case 'ForRangeStmt': {
        const startVal = await evalExpr(stmt.start, env);
        const endVal = await evalExpr(stmt.end, env);
        if (typeof startVal !== 'number' || typeof endVal !== 'number') {
          throw new RuntimeError(
            `البداية والنهاية في حلقة "لكل ... من ... الى" لازم يكونو أرقام (السطر ${stmt.line})`,
            stmt.line
          );
        }
        let stepVal = startVal <= endVal ? 1 : -1;
        if (stmt.step) {
          const s = await evalExpr(stmt.step, env);
          if (typeof s !== 'number' || s === 0) {
            throw new RuntimeError(
              `الخطوة في حلقة "لكل" لازم تكون رقم لا يساوي صفر (السطر ${stmt.line})`,
              stmt.line
            );
          }
          stepVal = s;
        }

        if (stepVal > 0) {
          for (let i = startVal; i <= endVal; i += stepVal) {
            await tick(stmt.line);
            const loopEnv = new Environment(env);
            loopEnv.define(stmt.variable, i, false);
            try {
              await execBlock(stmt.body, loopEnv);
            } catch (sig) {
              if (sig instanceof BreakSignal) break;
              if (sig instanceof ContinueSignal) continue;
              throw sig;
            }
          }
        } else {
          for (let i = startVal; i >= endVal; i += stepVal) {
            await tick(stmt.line);
            const loopEnv = new Environment(env);
            loopEnv.define(stmt.variable, i, false);
            try {
              await execBlock(stmt.body, loopEnv);
            } catch (sig) {
              if (sig instanceof BreakSignal) break;
              if (sig instanceof ContinueSignal) continue;
              throw sig;
            }
          }
        }
        return;
      }

      case 'ForInStmt': {
        const iterable = await evalExpr(stmt.iterable, env);
        let items: DzairValue[];
        if (Array.isArray(iterable)) {
          items = iterable;
        } else if (typeof iterable === 'string') {
          items = [...iterable];
        } else {
          throw new RuntimeError(
            `في "لكل ... في"، القيمة لازم تكون قائمة أو نص (السطر ${stmt.line})`,
            stmt.line
          );
        }
        for (const item of items) {
          await tick(stmt.line);
          const loopEnv = new Environment(env);
          loopEnv.define(stmt.variable, item, false);
          try {
            await execBlock(stmt.body, loopEnv);
          } catch (sig) {
            if (sig instanceof BreakSignal) break;
            if (sig instanceof ContinueSignal) continue;
            throw sig;
          }
        }
        return;
      }

      case 'FuncDecl': {
        const fn: DzairFunction = {
          kind: 'function',
          name: stmt.name,
          params: stmt.params,
          body: stmt.body,
          closure: env,
        };
        env.define(stmt.name, fn, false);
        return;
      }

      case 'ReturnStmt': {
        const val = stmt.value ? await evalExpr(stmt.value, env) : null;
        throw new ReturnSignal(val);
      }

      case 'BreakStmt':
        throw new BreakSignal();

      case 'ContinueStmt':
        throw new ContinueSignal();

      case 'ExprStmt':
        await evalExpr(stmt.expression, env);
        return;
    }
  };

  const assignTarget = async (
    target: Expr,
    newValue: DzairValue,
    env: Environment,
    line: number
  ) => {
    if (target.type === 'Identifier') {
      env.assign(target.name, newValue, line);
      return;
    }
    if (target.type === 'Index') {
      const obj = await evalExpr(target.object, env);
      const idx = await evalExpr(target.index, env);
      if (Array.isArray(obj) && typeof idx === 'number') {
        const i = Math.trunc(idx);
        if (i < 0 || i >= obj.length) {
          throw new RuntimeError(`الفهرس ${i} خارج حدود القائمة (السطر ${line})`, line);
        }
        obj[i] = newValue;
        return;
      }
      if (obj && typeof obj === 'object' && !Array.isArray(obj) && !('kind' in obj)) {
        obj[formatDzairValue(idx)] = newValue;
        return;
      }
      throw new RuntimeError(`ما تقدرش تعدل العنصر هنا (السطر ${line})`, line);
    }
    if (target.type === 'Member') {
      const obj = await evalExpr(target.object, env);
      if (obj && typeof obj === 'object' && !Array.isArray(obj) && !('kind' in obj)) {
        obj[target.property] = newValue;
        return;
      }
      throw new RuntimeError(`ما تقدرش تعدل الخاصية "${target.property}" (السطر ${line})`, line);
    }
  };

  const evalExpr = async (expr: Expr, env: Environment): Promise<DzairValue> => {
    await tick(expr.line);

    switch (expr.type) {
      case 'Literal':
        return expr.value;

      case 'Identifier':
        return env.get(expr.name, expr.line);

      case 'ArrayLit': {
        const result: DzairValue[] = [];
        for (const el of expr.elements) {
          result.push(await evalExpr(el, env));
        }
        return result;
      }

      case 'ObjectLit': {
        const obj: { [key: string]: DzairValue } = {};
        for (const entry of expr.entries) {
          obj[entry.key] = await evalExpr(entry.value, env);
        }
        return obj;
      }

      case 'Unary': {
        const val = await evalExpr(expr.operand, env);
        if (expr.operator === '-') {
          if (typeof val !== 'number') {
            throw new RuntimeError(
              `العلامة "-" تخدم مع الأرقام برك (السطر ${expr.line})`,
              expr.line
            );
          }
          return -val;
        }
        if (expr.operator === '!') {
          return !isTruthy(val);
        }
        return val;
      }

      case 'Binary': {
        if (expr.operator === '&&') {
          const left = await evalExpr(expr.left, env);
          if (!isTruthy(left)) return false;
          return isTruthy(await evalExpr(expr.right, env));
        }
        if (expr.operator === '||') {
          const left = await evalExpr(expr.left, env);
          if (isTruthy(left)) return true;
          return isTruthy(await evalExpr(expr.right, env));
        }

        const left = await evalExpr(expr.left, env);
        const right = await evalExpr(expr.right, env);

        switch (expr.operator) {
          case '+':
            if (typeof left === 'string' || typeof right === 'string') {
              return formatDzairValue(left) + formatDzairValue(right);
            }
            if (typeof left === 'number' && typeof right === 'number') {
              return left + right;
            }
            if (Array.isArray(left) && Array.isArray(right)) {
              return [...left, ...right];
            }
            throw new RuntimeError(
              `ما تقدرش تجمع ${getDzairTypeName(left)} مع ${getDzairTypeName(right)} (السطر ${expr.line})`,
              expr.line
            );
          case '-':
            if (typeof left === 'number' && typeof right === 'number') return left - right;
            throw new RuntimeError(`عملية الطرح "-" تحتاج رقمين (السطر ${expr.line})`, expr.line);
          case '*':
            if (typeof left === 'number' && typeof right === 'number') return left * right;
            if (typeof left === 'string' && typeof right === 'number') {
              return left.repeat(Math.max(0, Math.floor(right)));
            }
            throw new RuntimeError(`عملية الضرب "*" تحتاج رقمين (السطر ${expr.line})`, expr.line);
          case '/':
            if (typeof left === 'number' && typeof right === 'number') {
              if (right === 0) {
                throw new RuntimeError(`ما تقدرش تقسم على صفر! (السطر ${expr.line})`, expr.line);
              }
              return left / right;
            }
            throw new RuntimeError(`عملية القسمة "/" تحتاج رقمين (السطر ${expr.line})`, expr.line);
          case '%':
            if (typeof left === 'number' && typeof right === 'number') {
              if (right === 0) {
                throw new RuntimeError(`ما تقدرش تحسب باقي القسمة على صفر! (السطر ${expr.line})`, expr.line);
              }
              return left % right;
            }
            throw new RuntimeError(`عملية الباقي "%" تحتاج رقمين (السطر ${expr.line})`, expr.line);
          case '**':
            if (typeof left === 'number' && typeof right === 'number') return left ** right;
            throw new RuntimeError(`عملية الأس "**" تحتاج رقمين (السطر ${expr.line})`, expr.line);
          case '==':
            return isEqual(left, right);
          case '!=':
            return !isEqual(left, right);
          case '<':
            if (typeof left === 'number' && typeof right === 'number') return left < right;
            if (typeof left === 'string' && typeof right === 'string') return left < right;
            throw new RuntimeError(`المقارنة "<" تحتاج قيمتين من نفس النوع (السطر ${expr.line})`, expr.line);
          case '>':
            if (typeof left === 'number' && typeof right === 'number') return left > right;
            if (typeof left === 'string' && typeof right === 'string') return left > right;
            throw new RuntimeError(`المقارنة ">" تحتاج قيمتين من نفس النوع (السطر ${expr.line})`, expr.line);
          case '<=':
            if (typeof left === 'number' && typeof right === 'number') return left <= right;
            if (typeof left === 'string' && typeof right === 'string') return left <= right;
            throw new RuntimeError(`المقارنة "<=" تحتاج قيمتين من نفس النوع (السطر ${expr.line})`, expr.line);
          case '>=':
            if (typeof left === 'number' && typeof right === 'number') return left >= right;
            if (typeof left === 'string' && typeof right === 'string') return left >= right;
            throw new RuntimeError(`المقارنة ">=" تحتاج قيمتين من نفس النوع (السطر ${expr.line})`, expr.line);
        }
        return null;
      }

      case 'Assign': {
        const val = await evalExpr(expr.value, env);
        await assignTarget(expr.target, val, env, expr.line);
        return val;
      }

      case 'CompoundAssign': {
        const current = await evalExpr(expr.target, env);
        const delta = await evalExpr(expr.value, env);
        let updated: DzairValue;
        if (expr.operator === '+=') {
          if (typeof current === 'string' || typeof delta === 'string') {
            updated = formatDzairValue(current) + formatDzairValue(delta);
          } else if (typeof current === 'number' && typeof delta === 'number') {
            updated = current + delta;
          } else {
            throw new RuntimeError(`ما تقدرش تستعمل "+=" مع هاد النوع (السطر ${expr.line})`, expr.line);
          }
        } else {
          if (typeof current === 'number' && typeof delta === 'number') {
            updated = current - delta;
          } else {
            throw new RuntimeError(`ما تقدرش تستعمل "-=" مع هاد النوع (السطر ${expr.line})`, expr.line);
          }
        }
        await assignTarget(expr.target, updated, env, expr.line);
        return updated;
      }

      case 'Index': {
        const obj = await evalExpr(expr.object, env);
        const idx = await evalExpr(expr.index, env);
        if (Array.isArray(obj)) {
          if (typeof idx !== 'number') {
            throw new RuntimeError(`فهرس القائمة لازم يكون رقم (السطر ${expr.line})`, expr.line);
          }
          const i = Math.trunc(idx);
          if (i < 0 || i >= obj.length) {
            throw new RuntimeError(
              `الفهرس ${i} خارج حدود القائمة (طول القائمة ${obj.length}) (السطر ${expr.line})`,
              expr.line
            );
          }
          return obj[i];
        }
        if (typeof obj === 'string') {
          if (typeof idx !== 'number') {
            throw new RuntimeError(`فهرس النص لازم يكون رقم (السطر ${expr.line})`, expr.line);
          }
          const i = Math.trunc(idx);
          return obj[i] ?? null;
        }
        if (obj && typeof obj === 'object' && !('kind' in obj)) {
          return obj[formatDzairValue(idx)] ?? null;
        }
        throw new RuntimeError(`ما تقدرش تفتح عنصر بفهرس على هاد القيمة (السطر ${expr.line})`, expr.line);
      }

      case 'Member': {
        const obj = await evalExpr(expr.object, env);
        if (Array.isArray(obj) && (expr.property === 'طول' || expr.property === 'length')) {
          return obj.length;
        }
        if (typeof obj === 'string' && (expr.property === 'طول' || expr.property === 'length')) {
          return obj.length;
        }
        if (obj && typeof obj === 'object' && !Array.isArray(obj) && !('kind' in obj)) {
          return obj[expr.property] ?? null;
        }
        throw new RuntimeError(
          `الخاصية "${expr.property}" ما لقيناهاش هنا (السطر ${expr.line})`,
          expr.line
        );
      }

      case 'Call': {
        const callee = await evalExpr(expr.callee, env);
        const args: DzairValue[] = [];
        for (const arg of expr.args) {
          args.push(await evalExpr(arg, env));
        }

        if (isNativeFunction(callee)) {
          return await callee.call(args, expr.line);
        }
        if (isDzairFunction(callee)) {
          if (args.length !== callee.params.length) {
            throw new RuntimeError(
              `الخدمة "${callee.name}" تحتاج ${callee.params.length} معاملات، بصح بعتلها ${args.length} (السطر ${expr.line})`,
              expr.line
            );
          }
          const fnEnv = new Environment(callee.closure);
          for (let i = 0; i < callee.params.length; i++) {
            fnEnv.define(callee.params[i], args[i], false);
          }
          try {
            await execBlock(callee.body, fnEnv);
          } catch (sig) {
            if (sig instanceof ReturnSignal) {
              return sig.value;
            }
            throw sig;
          }
          return null;
        }

        throw new RuntimeError(`هاد القيمة ماشي خدمة باش تعيطلها (السطر ${expr.line})`, expr.line);
      }
    }
  };

  for (const stmt of program.body) {
    try {
      await execStmt(stmt, globalEnv);
    } catch (sig) {
      if (sig instanceof ReturnSignal) {
        throw new RuntimeError(`"رجع" تستعمل فقط داخل خدمة/دالة (السطر ${stmt.line})`, stmt.line);
      }
      if (sig instanceof BreakSignal) {
        throw new RuntimeError(`"حبس" تستعمل فقط داخل حلقة (السطر ${stmt.line})`, stmt.line);
      }
      if (sig instanceof ContinueSignal) {
        throw new RuntimeError(`"كمل" تستعمل فقط داخل حلقة (السطر ${stmt.line})`, stmt.line);
      }
      throw sig;
    }
  }

  // Collect top-level user variables (excluding built-in natives)
  const variables: ExecutionResult['variables'] = [];
  for (const [name, entry] of globalEnv.values.entries()) {
    if (
      entry.value &&
      typeof entry.value === 'object' &&
      !Array.isArray(entry.value) &&
      'kind' in entry.value &&
      entry.value.kind === 'native'
    ) {
      continue;
    }
    variables.push({
      name,
      type: getDzairTypeName(entry.value),
      value: formatDzairValue(entry.value),
      isConst: entry.isConst,
    });
  }

  return {
    variables,
    steps,
    durationMs: Number((performance.now() - startTime).toFixed(2)),
  };
}

export function countAstNodes(node: unknown): number {
  if (!node || typeof node !== 'object') return 0;
  if (Array.isArray(node)) {
    return node.reduce((sum, item) => sum + countAstNodes(item), 0);
  }
  const obj = node as Record<string, unknown>;
  let count = typeof obj.type === 'string' ? 1 : 0;
  for (const [k, v] of Object.entries(obj)) {
    if (k === 'type' || k === 'line') continue;
    if (v && typeof v === 'object') {
      count += countAstNodes(v);
    }
  }
  return count;
}
