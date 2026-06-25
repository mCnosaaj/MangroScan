import { BookOpen, Mail, MessageSquareText, Send, Wrench } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Button } from "../components/common/Button";
import { PageHeader } from "../components/common/PageHeader";
import { useApp } from "../context/AppContext";

const faqs = [
  {
    icon: BookOpen,
    question: "How is species confidence calculated?",
    answer:
      "The mock score represents the classifier's average confidence across accepted canopy detections.",
  },
  {
    icon: Wrench,
    question: "What happens when a drone is grounded?",
    answer:
      "Grounded aircraft remain visible in Fleet Manager and can be moved into a maintenance workflow.",
  },
  {
    icon: MessageSquareText,
    question: "Can this connect to a real backend?",
    answer:
      "Yes. Data and interfaces are separated so API services can replace the mock arrays later.",
  },
];

export function SupportPage() {
  const { showToast } = useApp();
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    event.currentTarget.reset();
    setSubmitted(true);
    showToast("Support request submitted successfully.", "success");
  };

  return (
    <div className="page">
      <PageHeader
        description="Find answers or send a mock request to the MANGROSCAN project support team."
        eyebrow="Help center"
        title="Support"
      />
      <section className="support-layout">
        <div className="faq-grid">
          {faqs.map(({ icon: Icon, question, answer }) => (
            <article className="panel faq-card" key={question}>
              <span className="panel__icon">
                <Icon size={20} />
              </span>
              <h3>{question}</h3>
              <p>{answer}</p>
            </article>
          ))}
        </div>
        <form className="panel support-form" onSubmit={handleSubmit}>
          <div className="panel__header">
            <div>
              <span className="eyebrow">Contact support</span>
              <h3>How can we help?</h3>
            </div>
            <Mail size={21} />
          </div>
          <label className="field">
            <span>Name</span>
            <input name="name" placeholder="Your name" required />
          </label>
          <label className="field">
            <span>Email</span>
            <input name="email" placeholder="you@example.com" required type="email" />
          </label>
          <label className="field">
            <span>Topic</span>
            <select name="topic">
              <option>Mission planning</option>
              <option>Drone fleet</option>
              <option>Species analysis</option>
              <option>Data export</option>
              <option>Technical issue</option>
            </select>
          </label>
          <label className="field">
            <span>Message</span>
            <textarea
              name="message"
              placeholder="Describe the issue or question."
              required
              rows={5}
            />
          </label>
          <Button icon={<Send size={17} />} type="submit">
            Send Request
          </Button>
          {submitted ? (
            <p className="form-success" role="status">
              Your request was received. A mock ticket has been created.
            </p>
          ) : null}
        </form>
      </section>
    </div>
  );
}
