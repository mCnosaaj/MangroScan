import Placeholder from "@tiptap/extension-placeholder";
import { Markdown } from "@tiptap/markdown";
import { EditorContent, useEditor, useEditorState, type Editor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { Bold, Heading2, Italic, Link2, List, ListOrdered, Redo2, Undo2, Unlink } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import rehypeSanitize from "rehype-sanitize";
import { Button } from "./Button";

const REPORT_MARKDOWN_ELEMENTS = [
  "p", "br", "h1", "h2", "h3", "h4", "h5", "h6", "strong", "em",
  "ul", "ol", "li", "blockquote", "code", "pre", "a",
];

function isAllowedMarkdownUrl(value: string) {
  try {
    const protocol = new URL(value).protocol.toLowerCase();
    return protocol === "http:" || protocol === "https:" || protocol === "mailto:";
  } catch {
    return false;
  }
}

function safeMarkdownUrl(value: string) {
  return isAllowedMarkdownUrl(value) ? value : "";
}

function syncAriaInvalid(targetEditor: Editor | null, invalid: boolean) {
  if (!targetEditor || targetEditor.isDestroyed) return;
  try {
    targetEditor.view.dom.setAttribute("aria-invalid", invalid ? "true" : "false");
  } catch {
    // TipTap attaches editorView asynchronously via <EditorContent />; onMount syncs once mounted.
  }
}

export interface RichTextEditorProps {
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  placeholder?: string;
  error?: string;
  ariaLabel: string;
  id?: string;
  maxLength?: number;
  compact?: boolean;
  className?: string;
}

export function RichTextEditor({
  value,
  onChange,
  disabled = false,
  placeholder = "Write report content…",
  error,
  ariaLabel,
  id,
  maxLength = 20_000,
  compact = false,
  className = "",
}: RichTextEditorProps) {
  const descriptionId = useId();
  const limitRestorePending = useRef(false);
  const onChangeRef = useRef(onChange);
  const isViewMounted = useRef(false);
  const lastAcceptedValue = useRef(value);
  const [sourceLength, setSourceLength] = useState(value.length);
  const [limitMessage, setLimitMessage] = useState("");
  const [linkOpen, setLinkOpen] = useState(false);
  const [linkValue, setLinkValue] = useState("");
  const [linkError, setLinkError] = useState("");
  const ariaInvalid = Boolean(error || limitMessage);
  const ariaInvalidRef = useRef(ariaInvalid);

  useEffect(() => { onChangeRef.current = onChange; }, [onChange]);
  useEffect(() => { ariaInvalidRef.current = ariaInvalid; }, [ariaInvalid]);

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: { levels: [2, 3] },
        horizontalRule: false,
        strike: false,
        underline: false,
        link: {
          autolink: false,
          linkOnPaste: false,
          openOnClick: false,
          isAllowedUri: (url, context) => context.defaultValidate(url) && isAllowedMarkdownUrl(url),
        },
      }),
      Markdown,
      Placeholder.configure({ placeholder }),
    ],
    content: value,
    contentType: "markdown",
    editable: !disabled,
    editorProps: {
      attributes: {
        "aria-describedby": descriptionId,
        "aria-invalid": ariaInvalid ? "true" : "false",
        "aria-label": ariaLabel,
        "aria-multiline": "true",
        ...(id ? { id } : {}),
        role: "textbox",
      },
    },
    onMount: ({ editor: mountedEditor }) => {
      isViewMounted.current = true;
      syncAriaInvalid(mountedEditor, ariaInvalidRef.current);
    },
    onUnmount: () => {
      isViewMounted.current = false;
    },
    onUpdate: ({ editor: currentEditor }) => {
      const nextValue = currentEditor.getMarkdown();
      if (limitRestorePending.current && nextValue === lastAcceptedValue.current) {
        limitRestorePending.current = false;
        setSourceLength(nextValue.length);
        return;
      }
      limitRestorePending.current = false;
      if (nextValue.length > maxLength && lastAcceptedValue.current.length <= maxLength) {
        limitRestorePending.current = true;
        currentEditor.commands.setContent(lastAcceptedValue.current, {
          contentType: "markdown",
          emitUpdate: false,
        });
        setSourceLength(lastAcceptedValue.current.length);
        setLimitMessage(`Content is limited to ${maxLength.toLocaleString()} Markdown characters.`);
        return;
      }
      lastAcceptedValue.current = nextValue;
      setSourceLength(nextValue.length);
      setLimitMessage(nextValue.length > maxLength
        ? `Remove ${(nextValue.length - maxLength).toLocaleString()} characters before saving.`
        : "");
      onChangeRef.current(nextValue);
    },
  });

  const toolbarState = useEditorState({
    editor,
    selector: ({ editor: currentEditor }) => {
      if (!currentEditor) return null;
      return {
        canRedo: currentEditor.can().redo(),
        canUndo: currentEditor.can().undo(),
        hasSelection: !currentEditor.state.selection.empty,
        isBold: currentEditor.isActive("bold"),
        isBulletList: currentEditor.isActive("bulletList"),
        isHeading: currentEditor.isActive("heading", { level: 2 }),
        isItalic: currentEditor.isActive("italic"),
        isLink: currentEditor.isActive("link"),
        isOrderedList: currentEditor.isActive("orderedList"),
      };
    },
  });

  useEffect(() => {
    if (!editor || editor.isDestroyed) return;
    editor.setEditable(!disabled);
    if (isViewMounted.current) {
      syncAriaInvalid(editor, ariaInvalid);
    }
  }, [ariaInvalid, disabled, editor]);

  useEffect(() => {
    if (!editor || editor.isDestroyed || editor.getMarkdown() === value) return;
    limitRestorePending.current = false;
    lastAcceptedValue.current = value;
    setSourceLength(value.length);
    setLimitMessage(value.length > maxLength
      ? `Remove ${(value.length - maxLength).toLocaleString()} characters before saving.`
      : "");
    editor.commands.setContent(value, { contentType: "markdown", emitUpdate: false });
  }, [editor, maxLength, value]);

  const openLinkEditor = () => {
    if (!editor) return;
    if (editor.isActive("link")) {
      editor.chain().focus().extendMarkRange("link").unsetLink().run();
      return;
    }
    setLinkValue("");
    setLinkError("");
    setLinkOpen(true);
  };

  const applyLink = () => {
    const href = linkValue.trim();
    if (!editor || !isAllowedMarkdownUrl(href)) {
      setLinkError("Use a complete http, https, or mailto link.");
      return;
    }
    editor.chain().focus().setLink({ href }).run();
    setLinkOpen(false);
    setLinkError("");
  };

  if (!editor) return <div className="rich-text-editor rich-text-editor--loading" role="status">Loading editor…</div>;

  const currentToolbarState = toolbarState ?? {
    canRedo: false,
    canUndo: false,
    hasSelection: false,
    isBold: false,
    isBulletList: false,
    isHeading: false,
    isItalic: false,
    isLink: false,
    isOrderedList: false,
  };

  const toolbarButton = (
    label: string,
    icon: React.ReactNode,
    active: boolean,
    action: () => void,
    actionDisabled = false,
  ) => <Button
    aria-label={label}
    aria-pressed={active}
    disabled={disabled || actionDisabled}
    icon={icon}
    onClick={action}
    size="icon"
    title={label}
    type="button"
    variant={active ? "secondary" : "ghost"}
  />;

  return <div className={`rich-text-editor${compact ? " rich-text-editor--compact" : ""}${disabled ? " rich-text-editor--disabled" : ""}${error || limitMessage ? " rich-text-editor--error" : ""} ${className}`.trim()}>
    <div aria-label={`${ariaLabel} formatting`} className="rich-text-editor__toolbar" role="toolbar">
      <div className="rich-text-editor__toolbar-group">
        {toolbarButton("Bold", <Bold size={16}/>, currentToolbarState.isBold, () => editor.chain().focus().toggleBold().run())}
        {toolbarButton("Italic", <Italic size={16}/>, currentToolbarState.isItalic, () => editor.chain().focus().toggleItalic().run())}
        {toolbarButton("Heading", <Heading2 size={16}/>, currentToolbarState.isHeading, () => editor.chain().focus().toggleHeading({ level: 2 }).run())}
      </div>
      <div className="rich-text-editor__toolbar-group">
        {toolbarButton("Bullet list", <List size={16}/>, currentToolbarState.isBulletList, () => editor.chain().focus().toggleBulletList().run())}
        {toolbarButton("Ordered list", <ListOrdered size={16}/>, currentToolbarState.isOrderedList, () => editor.chain().focus().toggleOrderedList().run())}
        {toolbarButton(currentToolbarState.isLink ? "Remove link" : "Add link", currentToolbarState.isLink ? <Unlink size={16}/> : <Link2 size={16}/>, currentToolbarState.isLink, openLinkEditor, !currentToolbarState.hasSelection && !currentToolbarState.isLink)}
      </div>
      <div className="rich-text-editor__toolbar-group rich-text-editor__toolbar-group--history">
        {toolbarButton("Undo", <Undo2 size={16}/>, false, () => editor.chain().focus().undo().run(), !currentToolbarState.canUndo)}
        {toolbarButton("Redo", <Redo2 size={16}/>, false, () => editor.chain().focus().redo().run(), !currentToolbarState.canRedo)}
      </div>
    </div>
    {linkOpen ? <div className="rich-text-editor__link-composer">
      <label htmlFor={`${descriptionId}-link`}>Link destination</label>
      <div><input autoFocus id={`${descriptionId}-link`} onChange={(event) => { setLinkValue(event.target.value); setLinkError(""); }} placeholder="https://example.org/protocol" type="url" value={linkValue}/><Button onClick={applyLink} size="sm" type="button">Apply</Button><Button onClick={() => setLinkOpen(false)} size="sm" type="button" variant="ghost">Cancel</Button></div>
      {linkError ? <p className="app-field__error" role="alert">{linkError}</p> : null}
    </div> : null}
    <EditorContent className="rich-text-editor__content" editor={editor}/>
    <div className="rich-text-editor__meta" id={descriptionId}>
      <span>{error || limitMessage || "Markdown source is stored securely; raw HTML and embedded media are not supported."}</span>
      <span className={sourceLength > maxLength ? "is-over-limit" : ""}>{sourceLength.toLocaleString()} / {maxLength.toLocaleString()}</span>
    </div>
  </div>;
}

export function MarkdownContent({ value, emptyText = "No report content recorded." }: { value: string | null | undefined; emptyText?: string }) {
  if (!value?.trim()) return <p className="markdown-content markdown-content--empty">{emptyText}</p>;
  return <div className="markdown-content">
    <ReactMarkdown
      allowedElements={REPORT_MARKDOWN_ELEMENTS}
      components={{
        a: ({ children, href }) => <a href={href} rel="noopener noreferrer" target="_blank">{children}</a>,
      }}
      rehypePlugins={[rehypeSanitize]}
      skipHtml
      unwrapDisallowed
      urlTransform={safeMarkdownUrl}
    >{value}</ReactMarkdown>
  </div>;
}
