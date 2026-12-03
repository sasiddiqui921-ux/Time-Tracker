"use client";

import { useState } from "react";
import { useStore } from "@/lib/store";
import type { Task, TaskStatus } from "@/lib/types";
import { addDays, todayISO } from "@/lib/utils";
import { Field, Modal } from "./ui";

export default function TaskModal({ task, onClose }: { task?: Task; onClose: () => void }) {
  const { projects, members, tags, tasks, add, update, remove, currentUserId } = useStore();
  const [title, setTitle] = useState(task?.title ?? "");
  const [projectId, setProjectId] = useState(task?.projectId ?? projects.find((p) => !p.archived)?.id ?? "");
  const [assigneeId, setAssigneeId] = useState(task?.assigneeId ?? currentUserId);
  const [status, setStatus] = useState<TaskStatus>(task?.status ?? "Open");
  const [dueDate, setDueDate] = useState(task?.dueDate ?? addDays(todayISO(), 7));
  const [estimateH, setEstimateH] = useState(String((task?.estimateMin ?? 240) / 60));
  const [tagIds, setTagIds] = useState<string[]>(task?.tagIds ?? []);
  const [description, setDescription] = useState(task?.description ?? "");

  function save() {
    if (!title.trim()) return;
    const data = {
      title: title.trim(), projectId, assigneeId, status, dueDate,
      estimateMin: Math.round((parseFloat(estimateH) || 0) * 60), tagIds, description,
    };
    if (task) update("tasks", task.id, data);
    else {
      const maxNum = Math.max(...tasks.map((t) => Number(t.key.split("-")[1]) || 0), 1400);
      add("tasks", { ...data, key: `TSAC-${maxNum + 1}` });
    }
    onClose();
  }

  return (
    <Modal
      title={task ? `Edit ${task.key}` : "Create task"}
      onClose={onClose}
      footer={
        <>
          {task && <button className="btn btn-danger" style={{ marginRight: "auto" }} onClick={() => { remove("tasks", [task.id]); onClose(); }}>Delete</button>}
          <button className="btn" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary" onClick={save} disabled={!title.trim()}>{task ? "Save" : "Create task"}</button>
        </>
      }
    >
      <div className="form-grid">
        <Field label="Title" full>
          <input className="input" autoFocus value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Design onboarding screens" />
        </Field>
        <Field label="Project">
          <select className="select" value={projectId} onChange={(e) => setProjectId(e.target.value)}>
            {projects.filter((p) => !p.archived).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </Field>
        <Field label="Assignee">
          <select className="select" value={assigneeId} onChange={(e) => setAssigneeId(e.target.value)}>
            {members.filter((m) => m.active).map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
          </select>
        </Field>
        <Field label="Status">
          <select className="select" value={status} onChange={(e) => setStatus(e.target.value as TaskStatus)}>
            <option>Open</option><option>In Progress</option><option>Done</option>
          </select>
        </Field>
        <Field label="Due date">
          <input type="date" className="input" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
        </Field>
        <Field label="Estimate (hours)">
          <input type="number" min="0" step="0.5" className="input" value={estimateH} onChange={(e) => setEstimateH(e.target.value)} />
        </Field>
        <Field label="Tags">
          <select className="select" value="" onChange={(e) => e.target.value && !tagIds.includes(e.target.value) && setTagIds([...tagIds, e.target.value])}>
            <option value="">Add tag…</option>
            {tags.filter((t) => !tagIds.includes(t.id)).map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>
        </Field>
        {tagIds.length > 0 && (
          <div className="full toolbar">
            {tagIds.map((id) => (
              <button key={id} type="button" className="chip" onClick={() => setTagIds(tagIds.filter((x) => x !== id))}>
                {tags.find((t) => t.id === id)?.name} ✕
              </button>
            ))}
          </div>
        )}
        <Field label="Description" full>
          <textarea className="textarea" value={description} onChange={(e) => setDescription(e.target.value)} />
        </Field>
      </div>
    </Modal>
  );
}
