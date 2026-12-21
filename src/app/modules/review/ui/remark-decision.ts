import { Component, input, model, output, linkedSignal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  CardReview,
  proposedResolution,
  reviewLabel,
  ReviewAction,
  ReviewResolution,
} from '../../../core/domain/card-reviews';

@Component({
  selector: 'kb-remark-decision',
  imports: [FormsModule],
  templateUrl: './remark-decision.html',
  styleUrl: './remark-decision.scss',
})
export class RemarkDecision {
  readonly ticket = input.required<CardReview>();
  readonly admin = input.required<boolean>();
  readonly saving = input.required<boolean>();
  readonly response = model('');
  readonly decide = output<{ action: ReviewAction; resolution?: ReviewResolution }>();
  readonly resolution = linkedSignal({
    source: () => this.ticket().id + ':' + this.ticket().version,
    computation: (): ReviewResolution => 'fixed',
  });
  readonly proposed = proposedResolution;
  readonly label = reviewLabel;
}
