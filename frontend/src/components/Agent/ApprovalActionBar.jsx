import React from 'react';
import { Check, X } from 'lucide-react';

/** Footer Reject / Approve buttons matching the DEUS approval cards. */
const ApprovalActionBar = ({ onReject, onApprove, onApproveAll, busy = false, rejectLabel = 'Reject', approveLabel = 'Approve', approveAllLabel = 'Approve All' }) => (
    <div
        style={{
            display: 'flex',
            justifyContent: 'flex-end',
            alignItems: 'center',
            gap: 8,
            padding: '10px 12px',
            borderTop: '1px solid rgba(255,255,255,0.08)',
            background: 'rgba(0,0,0,0.15)',
        }}
        dir="ltr"
    >
        <button
            type="button"
            disabled={busy}
            onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                if (!busy) onReject?.(e);
            }}
            title={rejectLabel}
            style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5,
                padding: '5px 12px',
                borderRadius: 6,
                fontSize: 12,
                fontWeight: 700,
                cursor: busy ? 'wait' : 'pointer',
                background: 'transparent',
                color: '#f87171',
                border: '1px solid rgba(248, 113, 113, 0.45)',
                opacity: busy ? 0.55 : 1,
            }}
        >
            <X size={13} strokeWidth={2.5} />
            {rejectLabel}
        </button>
        {onApproveAll && (
            <button
                type="button"
                disabled={busy}
                onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    if (!busy) onApproveAll?.(e);
                }}
                title={approveAllLabel}
                style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 5,
                    padding: '5px 12px',
                    borderRadius: 6,
                    fontSize: 12,
                    fontWeight: 700,
                    cursor: busy ? 'wait' : 'pointer',
                    background: 'transparent',
                    color: '#60a5fa',
                    border: '1px solid rgba(96, 165, 250, 0.45)',
                    opacity: busy ? 0.55 : 1,
                }}
            >
                <Check size={13} strokeWidth={2.5} />
                {approveAllLabel}
            </button>
        )}
        <button
            type="button"
            disabled={busy}
            onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                if (!busy) onApprove?.(e);
            }}
            title={approveLabel}
            style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5,
                padding: '5px 12px',
                borderRadius: 6,
                fontSize: 12,
                fontWeight: 700,
                cursor: busy ? 'wait' : 'pointer',
                background: 'transparent',
                color: '#4ade80',
                border: '1px solid rgba(74, 222, 128, 0.45)',
                opacity: busy ? 0.55 : 1,
            }}
        >
            <Check size={13} strokeWidth={2.5} />
            {approveLabel}
        </button>
    </div>
);

export default ApprovalActionBar;
