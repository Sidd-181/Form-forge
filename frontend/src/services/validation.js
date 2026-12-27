// Client-side mirror of the server's rules (server/src/validate.js). The server remains the source of truth.
const fieldIdPattern = /^[A-Za-z0-9_-]{1,40}$/;
const fileIdPattern = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
function isValidDate(value) {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value))
        return false;
    const date = new Date(`${value}T00:00:00.000Z`);
    return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function validateField(f, v) {
    const empty = v === undefined || v === '' || (typeof v === 'string' && v.trim() === '') || v === false || (Array.isArray(v) && v.length === 0);
    if (empty)
        return f.required ? 'This field is required' : null;
    if (f.type === 'file')
        return typeof v === 'object' && v !== null && !Array.isArray(v) && typeof v.fileId === 'string' && fileIdPattern.test(v.fileId) ? null : 'Upload a valid file';
    const s = String(v).trim();
    switch (f.type) {
        case 'short_text':
        case 'long_text':
            if (typeof v !== 'string')
                return 'Enter text';
            if (s.length > 5000)
                return 'Must be at most 5,000 characters';
            if (f.min != null && s.length < f.min)
                return `Must be at least ${f.min} characters`;
            if (f.max != null && s.length > f.max)
                return `Must be at most ${f.max} characters`;
            return null;
        case 'email': return typeof v === 'string' && s.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s) ? null : 'Enter a valid email address';
        case 'phone': return typeof v === 'string' && /^[+\d][\d\s()-]{5,19}$/.test(s) ? null : 'Enter a valid phone number';
        case 'number': {
            if (typeof v !== 'number' && typeof v !== 'string')
                return 'Enter a valid number';
            const n = Number(s);
            if (!Number.isFinite(n))
                return 'Enter a valid number';
            if (f.min != null && n < f.min)
                return `Must be at least ${f.min}`;
            if (f.max != null && n > f.max)
                return `Must be at most ${f.max}`;
            return null;
        }
        case 'dropdown':
        case 'multiple_choice': return typeof v === 'string' && (f.options ?? []).some(option => option.trim() === s) ? null : 'Choose one of the available options';
        case 'rating': return (typeof v === 'number' || typeof v === 'string') && Number.isInteger(Number(v)) && Number(v) >= 1 && Number(v) <= (f.max ?? 5) ? null : 'Choose a rating';
        case 'checkbox': return typeof v === 'boolean' ? null : 'Choose a valid checkbox value';
        case 'date': return isValidDate(v) ? null : 'Enter a valid date';
        default: return null;
    }
}
export function validateAll(fields, values) {
    const errors = {};
    for (const f of fields) {
        const e = validateField(f, values[f.id]);
        if (e)
            errors[f.id] = e;
    }
    return errors;
}
export function normalizeFormSteps(form) {
    let steps = Array.isArray(form.steps) ? form.steps.map(step => ({
        id: step.id,
        title: step.title ?? '',
        description: step.description ?? '',
        showIf: step.showIf ?? null,
    })) : [];
    if (!steps.length)
        steps = [{ id: 'step_1', title: 'Step 1', description: '', showIf: null }];
    const known = new Set(steps.map(step => step.id));
    return {
        ...form,
        steps,
        fields: (form.fields ?? []).map(field => ({
            ...field,
            stepId: field.stepId && known.has(field.stepId) ? field.stepId : steps[0].id,
            showIf: field.showIf ?? null,
        })),
    };
}
export function conditionalSourceFields(form, targetField) {
    const steps = form.steps ?? [];
    const stepIndexes = new Map(steps.map((step, index) => [step.id, index]));
    const targetStepId = targetField.stepId ?? steps[0]?.id;
    const targetStepIndex = stepIndexes.get(targetStepId) ?? 0;
    const targetFieldIndex = form.fields.findIndex(field => field.id === targetField.id);
    return form.fields.filter((source, sourceIndex) => {
        if (source.type === 'file' || source.id === targetField.id)
            return false;
        const sourceStepId = source.stepId ?? steps[0]?.id;
        const sourceStepIndex = stepIndexes.get(sourceStepId) ?? 0;
        return sourceStepIndex < targetStepIndex ||
            (sourceStepIndex === targetStepIndex && sourceIndex < targetFieldIndex);
    });
}
export function conditionalStepSourceFields(form, targetStepId) {
    const targetStepIndex = form.steps.findIndex(step => step.id === targetStepId);
    const stepIndexes = new Map(form.steps.map((step, index) => [step.id, index]));
    return form.fields.filter(field => field.type !== 'file' &&
        (stepIndexes.get(field.stepId ?? form.steps[0]?.id) ?? 0) < targetStepIndex);
}
export function conditionMatches(condition, values) {
    if (!condition?.fieldId)
        return true;
    const actual = values[condition.fieldId];
    const normalized = actual === true ? 'true' : actual === false ? 'false' : String(actual ?? '');
    return condition.operator === 'not_equals' ? normalized !== condition.value : normalized === condition.value;
}
export function visibleSteps(form, values) {
    return (form.steps ?? []).filter(step => conditionMatches(step.showIf, values));
}
export function visibleFields(form, values, stepId) {
    return (form.fields ?? []).filter(field =>
        (!stepId || field.stepId === stepId) &&
        conditionMatches(field.showIf, values)
    );
}
export function firstInvalidField(fields, errors) {
    return fields.find(field => errors[field.id]);
}
export function validateFieldDefinition(field) {
    if (!fieldIdPattern.test(field.id))
        return 'Field ID may contain only letters, numbers, underscores, and hyphens';
    if (field.label.length > 300)
        return 'Question label must be at most 300 characters';
    if (field.description != null && field.description.length > 1000)
        return 'Description must be at most 1,000 characters';
    if (field.placeholder != null && field.placeholder.length > 300)
        return 'Placeholder must be at most 300 characters';
    if (field.type === 'dropdown' || field.type === 'multiple_choice') {
        const options = field.options ?? [];
        if (options.length > 100 || options.some(option => option.length > 200))
            return 'Options must be at most 200 characters each and limited to 100';
        if (!options.length || options.some(option => !option.trim()))
            return 'Options cannot be empty';
        const normalized = options.map(option => option.trim().toLocaleLowerCase());
        if (new Set(normalized).size !== normalized.length)
            return 'Options must be unique';
    }
    else if (field.options && (field.options.length > 100 || field.options.some(option => option.length > 200))) {
        return 'Options must be at most 200 characters each and limited to 100';
    }
    if (field.type === 'short_text' || field.type === 'long_text') {
        if (field.min != null && (!Number.isInteger(field.min) || field.min < 0 || field.min > 5000))
            return 'Text minimum must be between 0 and 5,000';
        if (field.max != null && (!Number.isInteger(field.max) || field.max < 0 || field.max > 5000))
            return 'Text maximum must be between 0 and 5,000';
    }
    if (field.min != null && field.max != null && field.min > field.max)
        return 'Maximum must not be less than minimum';
    if (field.type === 'number' && ((field.min != null && !Number.isFinite(field.min)) || (field.max != null && !Number.isFinite(field.max))))
        return 'Number bounds must be finite';
    if (field.type === 'rating' && field.max != null && (!Number.isInteger(field.max) || field.max < 3 || field.max > 10))
        return 'Rating maximum must be between 3 and 10';
    if (field.type === 'file' && field.max != null && (!Number.isFinite(field.max) || field.max < 1))
        return 'File size maximum must be at least 1 MB';
    return null;
}
export function validateFieldDefinitions(fields) {
    const errors = {};
    if (fields.length > 100) {
        for (const field of fields.slice(100))
            errors[field.id] = 'Forms may have at most 100 fields';
    }
    const ids = new Set();
    fields.forEach(field => {
        const error = validateFieldDefinition(field);
        if (error)
            errors[field.id] = error;
        if (ids.has(field.id))
            errors[field.id] = 'Field IDs must be unique';
        ids.add(field.id);
    });
    return errors;
}
function sameCondition(left, right) {
    return left?.fieldId === right?.fieldId &&
        left?.operator === right?.operator &&
        left?.value === right?.value;
}
function isValidConditionValue(field, condition) {
    const value = condition.value;
    if (!value.trim() || field.type === 'file')
        return false;
    if (field.type === 'dropdown' || field.type === 'multiple_choice')
        return (field.options ?? []).some(option => option.trim() === value);
    if (field.type === 'checkbox')
        return value === 'true' || value === 'false';
    if (field.type === 'rating') {
        const rating = Number(value);
        return Number.isInteger(rating) && rating >= 1 && rating <= (field.max ?? 5) && String(rating) === value;
    }
    if (field.type === 'number') {
        const number = Number(value);
        return Number.isFinite(number) && String(number) === value &&
            (field.min == null || number >= field.min) &&
            (field.max == null || number <= field.max);
    }
    return field.type !== 'date' || isValidDate(value);
}
function canConditionMatch(field, condition) {
    const finiteValues = field.type === 'dropdown' || field.type === 'multiple_choice'
        ? (field.options ?? []).map(option => option.trim())
        : field.type === 'checkbox'
            ? ['true', 'false']
            : field.type === 'rating'
                ? Array.from({ length: field.max ?? 5 }, (_, index) => String(index + 1))
                : field.type === 'number' && field.min != null && field.min === field.max
                    ? [String(field.min)]
                    : null;
    const values = finiteValues && !field.required ? [...finiteValues, ''] : finiteValues;
    if (!values)
        return true;
    return values.some(value => condition.operator === 'equals' ? value === condition.value : value !== condition.value);
}
function conditionsCanOverlap(field, first, second) {
    if (first.fieldId !== second.fieldId)
        return true;
    const finiteValues = field.type === 'dropdown' || field.type === 'multiple_choice'
        ? (field.options ?? []).map(option => option.trim())
        : field.type === 'checkbox'
            ? ['true', 'false']
            : field.type === 'rating'
                ? Array.from({ length: field.max ?? 5 }, (_, index) => String(index + 1))
                : field.type === 'number' && field.min != null && field.min === field.max
                    ? [String(field.min)]
                    : null;
    const values = finiteValues
        ? (field.required ? finiteValues : [...finiteValues, ''])
        : [first.value, second.value, '', '__other__'];
    const matches = (value, condition) => condition.operator === 'equals'
        ? value === condition.value
        : value !== condition.value;
    return values.some(value => matches(value, first) && matches(value, second));
}
export function conditionalLogicIssues(form) {
    const fields = form.fields ?? [];
    const steps = form.steps?.length ? form.steps : [{ id: 'step_1' }];
    const stepIndexes = new Map(steps.map((step, index) => [step.id, index]));
    const fieldIndexes = new Map(fields.map((field, index) => [field.id, index]));
    const fieldsById = new Map(fields.map(field => [field.id, field]));
    const stepFor = field => stepIndexes.has(field.stepId) ? field.stepId : steps[0].id;
    const issues = [];
    const graph = new Map();
    const addEdge = (from, to) => graph.get(from)?.push(to);
    steps.forEach(step => graph.set(`step:${step.id}`, []));
    fields.forEach(field => graph.set(`field:${field.id}`, []));
    fields.forEach(field => addEdge(`field:${field.id}`, `step:${stepFor(field)}`));

    const validateCondition = (condition, path, targetConditions, targetStepId, targetFieldIndex) => {
        if (!condition?.fieldId)
            return;
        const source = fieldsById.get(condition.fieldId);
        if (!source) {
            issues.push({ path, message: 'Condition references a question that no longer exists' });
            return;
        }
        if (source.type === 'file') {
            issues.push({ path, message: 'File questions cannot control conditional logic' });
            return;
        }
        if (!isValidConditionValue(source, condition)) {
            issues.push({ path, message: 'Condition value is not a valid answer for the referenced question' });
            return;
        }
        if (!canConditionMatch(source, condition)) {
            issues.push({ path, message: 'This condition can never be satisfied' });
            return;
        }
        const sourceStepId = stepFor(source);
        const sourceStepIndex = stepIndexes.get(sourceStepId) ?? 0;
        const targetStepIndex = stepIndexes.get(targetStepId) ?? 0;
        if (targetFieldIndex === undefined ? sourceStepIndex >= targetStepIndex
            : sourceStepIndex > targetStepIndex ||
                (sourceStepIndex === targetStepIndex && fieldIndexes.get(source.id) >= targetFieldIndex)) {
            issues.push({ path, message: 'Conditions must reference a question from an earlier step or position' });
        }
        const sourceGates = [steps[sourceStepIndex]?.showIf, source.showIf].filter(Boolean);
        if (sourceGates.some(gate => !targetConditions.some(target => sameCondition(gate, target)))) {
            issues.push({ path, message: 'The referenced question is not visible in every flow that uses this condition' });
        }
        const targetNode = path[0] === 'steps' ? `step:${steps[targetStepIndex]?.id}` : `field:${fields[targetFieldIndex]?.id}`;
        addEdge(targetNode, `field:${source.id}`);
    };

    steps.forEach((step, index) => {
        if (step.showIf) {
            validateCondition(step.showIf, ['steps', index, 'showIf'], [step.showIf], step.id);
        }
    });
    fields.forEach((field, index) => {
        if (!field.showIf)
            return;
        const stepId = stepFor(field);
        const stepIndex = stepIndexes.get(stepId) ?? 0;
        validateCondition(field.showIf, ['fields', index, 'showIf'], [steps[stepIndex]?.showIf, field.showIf].filter(Boolean), stepId, index);
    });

    const state = new Map();
    let hasCycle = false;
    const visit = node => {
        if (state.get(node) === 1) {
            hasCycle = true;
            return;
        }
        if (state.get(node) === 2)
            return;
        state.set(node, 1);
        for (const dependency of graph.get(node) ?? [])
            visit(dependency);
        state.set(node, 2);
    };
    for (const node of graph.keys())
        visit(node);
    if (hasCycle)
        issues.push({ path: ['fields'], message: 'Conditional logic cannot contain circular dependencies' });

    for (const [stepIndex, step] of steps.entries()) {
        const stepFields = fields.filter(field => stepFor(field) === step.id);
        const reachableField = stepFields.some(field => {
            if (!step.showIf || !field.showIf || step.showIf.fieldId !== field.showIf.fieldId)
                return true;
            const source = fieldsById.get(step.showIf.fieldId);
            return source && conditionsCanOverlap(source, step.showIf, field.showIf);
        });
        if (stepFields.length && !reachableField)
            issues.push({ path: ['steps', stepIndex], message: 'This step has no question visible when the step is shown' });
    }
    return issues;
}
export function validateFormContent(form) {
    if (!form.title.trim() || form.title.trim().length > 200)
        return 'Form title must contain 1 to 200 characters';
    if (form.description.length > 2000)
        return 'Description must be at most 2,000 characters';
    if (!/^#[0-9a-fA-F]{6}$/.test(form.accent))
        return 'Choose a valid accent color';
    const steps = form.steps?.length ? form.steps : [{ id: 'step_1' }];
    if (steps.length === 0)
        return 'Add at least one step';
    if (new Set(steps.map(step => step.id)).size !== steps.length)
        return 'Step IDs must be unique';
    if (steps.some(step => !(form.fields ?? []).some(field => (field.stepId ?? steps[0].id) === step.id)))
        return 'Every step must contain at least one question';
    if (steps.some(step => step.title != null && step.title.length > 200))
        return 'Step title must be at most 200 characters';
    return Object.values(validateFieldDefinitions(form.fields))[0] ??
        conditionalLogicIssues(form)[0]?.message ??
        null;
}
