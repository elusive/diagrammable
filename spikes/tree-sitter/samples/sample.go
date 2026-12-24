package orders

import (
	"errors"
	"fmt"
)

type Repo interface {
	Find(id string) (*Order, error)
}

type Order struct {
	ID    string
	Lines []string
}

type Service struct {
	repo Repo
	Order
}

func NewService(r Repo) *Service { return &Service{repo: r} }

func (s *Service) Total(id string) (int, error) {
	o, err := s.repo.Find(id)
	if err != nil {
		return 0, fmt.Errorf("find: %w", err)
	}
	n := 0
	for _, l := range o.Lines {
		switch {
		case len(l) > 3:
			n += 2
		default:
			n++
		}
	}
	if n == 0 {
		return 0, errors.New("empty")
	}
	return n, nil
}
